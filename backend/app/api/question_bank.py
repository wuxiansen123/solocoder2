from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, or_, and_
from typing import List, Optional
import numpy as np
from sklearn.metrics.pairwise import cosine_similarity
from ..database import get_db
from ..models import (
    QuestionBank, QuestionBankStatus, QuestionType,
    UserFavorite, User, InterviewQuestion
)
from ..schemas import QuestionBankCreate, QuestionBankResponse
from ..auth import get_current_user

router = APIRouter(prefix="/question-bank", tags=["question-bank"])


@router.post("", response_model=dict)
async def create_question(
    question_data: QuestionBankCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    question = QuestionBank(
        question_content=question_data.question_content,
        question_type=QuestionType(question_data.question_type),
        position_category=question_data.position_category,
        difficulty_level=question_data.difficulty_level,
        tags=question_data.tags,
        coding_language=question_data.coding_language,
        choice_options=question_data.choice_options,
        correct_answer=question_data.correct_answer,
        reference_answer=question_data.reference_answer,
        creator_id=current_user.id,
        status=QuestionBankStatus.PRIVATE
    )
    db.add(question)
    await db.commit()
    await db.refresh(question)

    return {"success": True, "data": QuestionBankResponse.from_orm(question)}


@router.get("", response_model=dict)
async def get_questions(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    question_type: Optional[str] = None,
    position_category: Optional[str] = None,
    difficulty_level: Optional[str] = None,
    search: Optional[str] = None,
    show_public: bool = True,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    query = select(QuestionBank)

    conditions = []
    if show_public:
        conditions.append(QuestionBank.status == QuestionBankStatus.PUBLIC)
    else:
        conditions.append(QuestionBank.creator_id == current_user.id)

    if question_type:
        conditions.append(QuestionBank.question_type == QuestionType(question_type))

    if position_category:
        conditions.append(QuestionBank.position_category == position_category)

    if difficulty_level:
        conditions.append(QuestionBank.difficulty_level == difficulty_level)

    if search:
        search_pattern = f"%{search}%"
        conditions.append(
            or_(
                QuestionBank.question_content.ilike(search_pattern),
                QuestionBank.search_vector.ilike(search_pattern)
            )
        )

    if conditions:
        query = query.where(and_(*conditions))

    count_query = select(func.count()).select_from(query.subquery())
    total_result = await db.execute(count_query)
    total = total_result.scalar() or 0

    query = query.order_by(QuestionBank.use_count.desc(), QuestionBank.created_at.desc())
    query = query.offset((page - 1) * per_page).limit(per_page)

    result = await db.execute(query)
    questions = result.scalars().all()

    favorite_result = await db.execute(
        select(UserFavorite.question_id).where(UserFavorite.user_id == current_user.id)
    )
    favorite_ids = set(favorite_result.scalars().all())

    response_data = []
    for q in questions:
        q_response = QuestionBankResponse.from_orm(q)
        q_response.is_favorite = q.id in favorite_ids
        response_data.append(q_response)

    return {
        "success": True,
        "data": {
            "questions": response_data,
            "total": total,
            "page": page,
            "per_page": per_page
        }
    }


@router.get("/hot", response_model=dict)
async def get_hot_questions(
    limit: int = Query(20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(QuestionBank)
        .where(QuestionBank.status == QuestionBankStatus.PUBLIC)
        .order_by(QuestionBank.use_count.desc(), QuestionBank.like_count.desc())
        .limit(limit)
    )
    questions = result.scalars().all()

    favorite_result = await db.execute(
        select(UserFavorite.question_id).where(UserFavorite.user_id == current_user.id)
    )
    favorite_ids = set(favorite_result.scalars().all())

    response_data = []
    for q in questions:
        q_response = QuestionBankResponse.from_orm(q)
        q_response.is_favorite = q.id in favorite_ids
        response_data.append(q_response)

    return {"success": True, "data": response_data}


@router.post("/{question_id}/favorite", response_model=dict)
async def toggle_favorite(
    question_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(QuestionBank).where(QuestionBank.id == question_id)
    )
    question = result.scalar_one_or_none()

    if not question:
        raise HTTPException(status_code=404, detail="题目不存在")

    result = await db.execute(
        select(UserFavorite).where(
            UserFavorite.user_id == current_user.id,
            UserFavorite.question_id == question_id
        )
    )
    favorite = result.scalar_one_or_none()

    if favorite:
        await db.delete(favorite)
        await db.commit()
        return {"success": True, "data": {"is_favorite": False}}
    else:
        new_favorite = UserFavorite(user_id=current_user.id, question_id=question_id)
        db.add(new_favorite)
        await db.commit()
        return {"success": True, "data": {"is_favorite": True}}


@router.post("/{question_id}/like", response_model=dict)
async def like_question(
    question_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(QuestionBank).where(QuestionBank.id == question_id)
    )
    question = result.scalar_one_or_none()

    if not question:
        raise HTTPException(status_code=404, detail="题目不存在")

    question.like_count += 1
    await db.commit()

    return {"success": True, "data": {"like_count": question.like_count}}


@router.get("/recommendations", response_model=dict)
async def get_recommended_questions(
    position: str = Query(...),
    count: int = Query(12, ge=5, le=30),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    from ..resume_parser import ResumeParser
    parser = ResumeParser()

    result = await db.execute(
        select(QuestionBank).where(
            QuestionBank.status == QuestionBankStatus.PUBLIC,
            QuestionBank.position_category == position
        )
    )
    all_questions = result.scalars().all()

    if not all_questions:
        result = await db.execute(
            select(QuestionBank)
            .where(QuestionBank.status == QuestionBankStatus.PUBLIC)
            .limit(count)
        )
        all_questions = result.scalars().all()

    user_tags = [position, "面试", "职业"]

    question_vectors = []
    for q in all_questions:
        tags = q.tags or []
        tag_text = " ".join(tags) + " " + (q.position_category or "")
        question_vectors.append(tag_text)

    user_vector = " ".join(user_tags)
    all_texts = question_vectors + [user_vector]

    vectorizer = {}
    vocab = set()
    for text in all_texts:
        for word in text.lower().split():
            vocab.add(word)

    vocab_list = list(vocab)

    def text_to_vector(text):
        vector = np.zeros(len(vocab_list))
        words = text.lower().split()
        for word in words:
            if word in vocab_list:
                vector[vocab_list.index(word)] += 1
        return vector

    if len(vocab_list) > 0:
        user_vec = text_to_vector(user_vector)
        similarities = []
        for i, q in enumerate(all_questions):
            q_vec = text_to_vector(question_vectors[i])
            sim = cosine_similarity([user_vec], [q_vec])[0][0] if np.sum(user_vec) > 0 and np.sum(q_vec) > 0 else 0.5
            similarities.append((q, sim))

        similarities.sort(key=lambda x: x[1], reverse=True)
        sorted_questions = [q for q, s in similarities]
    else:
        sorted_questions = list(all_questions)

    difficulty_order = {"beginner": 1, "easy": 1, "medium": 2, "hard": 3, "expert": 4}
    selected_questions = []
    difficulty_counts = {1: count // 4, 2: count // 3, 3: count // 4, 4: count // 6}
    total = sum(difficulty_counts.values())
    if total < count:
        difficulty_counts[2] += count - total

    for q in sorted_questions:
        d_level = difficulty_order.get(q.difficulty_level, 2)
        if difficulty_counts[d_level] > 0:
            selected_questions.append(q)
            difficulty_counts[d_level] -= 1
        if len(selected_questions) >= count:
            break

    if len(selected_questions) < count:
        for q in sorted_questions:
            if q not in selected_questions:
                selected_questions.append(q)
                if len(selected_questions) >= count:
                    break

    favorite_result = await db.execute(
        select(UserFavorite.question_id).where(UserFavorite.user_id == current_user.id)
    )
    favorite_ids = set(favorite_result.scalars().all())

    response_data = []
    for q in selected_questions:
        q_response = QuestionBankResponse.from_orm(q)
        q_response.is_favorite = q.id in favorite_ids
        response_data.append(q_response)

    return {"success": True, "data": response_data}
