from fastapi import APIRouter, Depends, HTTPException, status, Query, UploadFile, File
from fastapi.responses import StreamingResponse, FileResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc
from typing import List, Optional
import json
import os
import uuid
from datetime import datetime, timedelta
from ..database import get_db
from ..models import User, Interview, InterviewQuestion, InterviewStatus, QuestionStatus, InterviewMode, QuestionType
from ..schemas import (
    InterviewCreate, InterviewResponse, InterviewQuestionResponse,
    InterviewListResponse, SubmitAnswerRequest, InterviewReportResponse
)
from ..auth import get_current_user
from ..llm_service import get_llm_provider, generate_questions_prompt, generate_report_prompt, generate_follow_up_prompt, generate_sample_answer_prompt
from ..scoring_service import get_scoring_service

router = APIRouter(prefix="/interviews", tags=["interviews"])

UPLOAD_DIR = "interview_recordings"
os.makedirs(UPLOAD_DIR, exist_ok=True)


@router.post("", response_model=dict)
async def create_interview(
    interview_data: InterviewCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    new_interview = Interview(
        user_id=current_user.id,
        interview_type=interview_data.interview_type,
        target_position=interview_data.target_position,
        job_description=interview_data.job_description,
        status=InterviewStatus.PENDING
    )
    
    db.add(new_interview)
    await db.commit()
    await db.refresh(new_interview)

    return {
        "success": True,
        "data": InterviewResponse.from_orm(new_interview)
    }


@router.post("/{interview_id}/generate-questions", response_model=dict)
async def generate_interview_questions(
    interview_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(Interview).where(
            Interview.id == interview_id,
            Interview.user_id == current_user.id
        )
    )
    interview = result.scalar_one_or_none()
    
    if not interview:
        raise HTTPException(status_code=404, detail="面试不存在")

    llm_provider = get_llm_provider()
    messages = generate_questions_prompt(interview.interview_type, interview.job_description)
    result_str = await llm_provider.generate(messages)
    
    try:
        questions_data = json.loads(result_str)
    except json.JSONDecodeError:
        start = result_str.find('[')
        end = result_str.rfind(']') + 1
        if start != -1 and end != -1:
            questions_data = json.loads(result_str[start:end])
        else:
            questions_data = []

    for i, q_data in enumerate(questions_data):
        question = InterviewQuestion(
            interview_id=interview.id,
            question_number=i + 1,
            question_content=q_data.get("question_content", ""),
            question_type=q_data.get("question_type", "通用"),
            status=QuestionStatus.PENDING
        )
        db.add(question)

    interview.total_questions = len(questions_data)
    await db.commit()

    return {
        "success": True,
        "data": {"questions_count": len(questions_data)}
    }


@router.get("", response_model=dict)
async def get_interviews(
    page: int = Query(1, ge=1),
    per_page: int = Query(10, ge=1, le=50),
    status: InterviewStatus = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    query = select(Interview).where(Interview.user_id == current_user.id)
    
    if status:
        query = query.where(Interview.status == status)
    
    query = query.order_by(desc(Interview.created_at))
    
    count_query = select(func.count()).select_from(query.subquery())
    total_result = await db.execute(count_query)
    total = total_result.scalar()

    offset = (page - 1) * per_page
    query = query.offset(offset).limit(per_page)
    
    result = await db.execute(query)
    interviews = result.scalars().all()

    return {
        "success": True,
        "data": {
            "interviews": [InterviewResponse.from_orm(i) for i in interviews],
            "total": total,
            "page": page,
            "per_page": per_page
        }
    }


@router.get("/{interview_id}", response_model=dict)
async def get_interview(
    interview_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(Interview).where(
            Interview.id == interview_id,
            Interview.user_id == current_user.id
        )
    )
    interview = result.scalar_one_or_none()
    
    if not interview:
        raise HTTPException(status_code=404, detail="面试不存在")

    return {
        "success": True,
        "data": InterviewResponse.from_orm(interview)
    }


@router.get("/{interview_id}/questions", response_model=dict)
async def get_interview_questions(
    interview_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(Interview).where(
            Interview.id == interview_id,
            Interview.user_id == current_user.id
        )
    )
    interview = result.scalar_one_or_none()
    
    if not interview:
        raise HTTPException(status_code=404, detail="面试不存在")

    result = await db.execute(
        select(InterviewQuestion).where(
            InterviewQuestion.interview_id == interview_id
        ).order_by(InterviewQuestion.question_number)
    )
    questions = result.scalars().all()

    return {
        "success": True,
        "data": [InterviewQuestionResponse.from_orm(q) for q in questions]
    }


@router.post("/{interview_id}/start", response_model=dict)
async def start_interview(
    interview_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(Interview).where(
            Interview.id == interview_id,
            Interview.user_id == current_user.id
        )
    )
    interview = result.scalar_one_or_none()
    
    if not interview:
        raise HTTPException(status_code=404, detail="面试不存在")

    interview.status = InterviewStatus.ONGOING
    interview.started_at = datetime.utcnow()
    await db.commit()

    return {"success": True, "message": "面试已开始"}


@router.get("/{interview_id}/chat", response_class=StreamingResponse)
async def chat_stream(
    interview_id: int,
    question_index: int = Query(1, ge=1),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(Interview).where(
            Interview.id == interview_id,
            Interview.user_id == current_user.id
        )
    )
    interview = result.scalar_one_or_none()
    
    if not interview:
        raise HTTPException(status_code=404, detail="面试不存在")

    result = await db.execute(
        select(InterviewQuestion).where(
            InterviewQuestion.interview_id == interview_id,
            InterviewQuestion.question_number == question_index
        )
    )
    question = result.scalar_one_or_none()
    
    if not question:
        raise HTTPException(status_code=404, detail="问题不存在")

    async def generate():
        question_text = question.question_content
        for char in question_text:
            yield f"data: {json.dumps({'type': 'token', 'content': char}, ensure_ascii=False)}\n\n"
        yield f"data: {json.dumps({'type': 'done'}, ensure_ascii=False)}\n\n"

    return StreamingResponse(generate(), media_type="text/event-stream")


@router.post("/{interview_id}/questions/{question_number}/answer", response_model=dict)
async def submit_answer(
    interview_id: int,
    question_number: int,
    answer_data: SubmitAnswerRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(Interview).where(
            Interview.id == interview_id,
            Interview.user_id == current_user.id
        )
    )
    interview = result.scalar_one_or_none()
    
    if not interview:
        raise HTTPException(status_code=404, detail="面试不存在")

    result = await db.execute(
        select(InterviewQuestion).where(
            InterviewQuestion.interview_id == interview_id,
            InterviewQuestion.question_number == question_number
        )
    )
    question = result.scalar_one_or_none()
    
    if not question:
        raise HTTPException(status_code=404, detail="问题不存在")

    question.user_answer = answer_data.answer
    question.status = QuestionStatus.ANSWERED
    interview.completed_questions += 1

    scoring_service = get_scoring_service()
    scores = await scoring_service.score_answer(
        question.question_content,
        answer_data.answer,
        interview.interview_type
    )
    
    question.scores = {k: v for k, v in scores.items() if k != "comment"}
    question.ai_comment = scores.get("comment", "")

    await db.commit()

    return {
        "success": True,
        "data": {"scores": question.scores, "comment": question.ai_comment}
    }


@router.post("/{interview_id}/complete", response_model=dict)
async def complete_interview(
    interview_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(Interview).where(
            Interview.id == interview_id,
            Interview.user_id == current_user.id
        )
    )
    interview = result.scalar_one_or_none()
    
    if not interview:
        raise HTTPException(status_code=404, detail="面试不存在")

    result = await db.execute(
        select(InterviewQuestion).where(
            InterviewQuestion.interview_id == interview_id
        ).order_by(InterviewQuestion.question_number)
    )
    questions = result.scalars().all()

    all_scores = [q.scores for q in questions if q.scores]
    
    scoring_service = get_scoring_service()
    final_scores = scoring_service.calculate_final_scores(interview, all_scores)
    
    interview.final_score = final_scores
    interview.status = InterviewStatus.COMPLETED
    interview.ended_at = datetime.utcnow()
    interview.current_score = final_scores.get("total", 0)

    current_user.total_interviews += 1
    all_user_interviews = await db.execute(
        select(Interview).where(
            Interview.user_id == current_user.id,
            Interview.status == InterviewStatus.COMPLETED
        )
    )
    completed_interviews = all_user_interviews.scalars().all()
    if completed_interviews:
        avg_score = sum(i.current_score for i in completed_interviews) / len(completed_interviews)
        current_user.average_score = avg_score

    from ..voice_analysis import analyze_voice
    voice_analysis = analyze_voice(text=" ".join([q.user_answer or "" for q in questions]), position=interview.target_position)
    interview.voice_analysis = voice_analysis
    interview.keyword_hits = voice_analysis.get("keywords", {})

    from ..models import UserSkillSnapshot
    dimension_scores = {
        "completeness": final_scores.get("completeness", 0),
        "clarity": final_scores.get("clarity", 0),
        "depth": final_scores.get("depth", 0),
        "fluency": final_scores.get("fluency", 0),
        "confidence": voice_analysis.get("confidence_score", 5)
    }
    skill_snapshot = UserSkillSnapshot(
        user_id=current_user.id,
        dimension_scores=dimension_scores,
        overall_score=final_scores.get("total", 0),
        interview_id=interview.id
    )
    db.add(skill_snapshot)

    await db.commit()

    from ..models import Notification
    notification = Notification(
        user_id=current_user.id,
        type="interview_complete",
        title="面试已完成",
        content={"interview_id": interview.id, "score": final_scores.get("total", 0)},
        related_id=interview.id
    )
    db.add(notification)
    await db.commit()

    return {
        "success": True,
        "data": final_scores
    }


@router.get("/{interview_id}/report", response_model=dict)
async def get_interview_report(
    interview_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(Interview).where(
            Interview.id == interview_id,
            Interview.user_id == current_user.id
        )
    )
    interview = result.scalar_one_or_none()
    
    if not interview:
        raise HTTPException(status_code=404, detail="面试不存在")

    if interview.status != InterviewStatus.COMPLETED:
        raise HTTPException(status_code=400, detail="面试尚未完成")

    result = await db.execute(
        select(InterviewQuestion).where(
            InterviewQuestion.interview_id == interview_id
        ).order_by(InterviewQuestion.question_number)
    )
    questions = result.scalars().all()

    qa_list = [
        {
            "question": q.question_content,
            "answer": q.user_answer or "",
            "scores": q.scores or {}
        }
        for q in questions
    ]

    llm_provider = get_llm_provider()
    messages = generate_report_prompt(qa_list, interview.interview_type)
    report_result = await llm_provider.generate(messages)
    
    try:
        report_data = json.loads(report_result)
    except json.JSONDecodeError:
        start = report_result.find('{')
        end = report_result.rfind('}') + 1
        if start != -1 and end != -1:
            report_data = json.loads(report_result[start:end])
        else:
            report_data = {
                "strengths": ["表现良好"],
                "improvements": ["继续努力"],
                "recommendations": ["继续学习相关知识"]
            }

    return {
        "success": True,
        "data": {
            "user": {
                "id": current_user.id,
                "nickname": current_user.nickname,
                "email": current_user.email
            },
            "interview": InterviewResponse.from_orm(interview),
            "questions": [InterviewQuestionResponse.from_orm(q) for q in questions],
            "overall_scores": interview.final_score or {},
            "strengths": report_data.get("strengths", []),
            "improvements": report_data.get("improvements", []),
            "recommendations": report_data.get("recommendations", [])
        }
    }


from sqlalchemy import func
from pydantic import BaseModel

class FollowUpRequest(BaseModel):
    user_answer: str

class CodeExecutionRequest(BaseModel):
    code: str
    language: str
    input_data: Optional[str] = None

@router.post("/{interview_id}/questions/{question_number}/follow-up", response_model=dict)
async def generate_follow_up_question(
    interview_id: int,
    question_number: int,
    follow_up_data: FollowUpRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(Interview).where(
            Interview.id == interview_id,
            Interview.user_id == current_user.id
        )
    )
    interview = result.scalar_one_or_none()
    
    if not interview:
        raise HTTPException(status_code=404, detail="面试不存在")
    
    if interview.mode != InterviewMode.PRESSURE:
        raise HTTPException(status_code=400, detail="只有压力面试模式才有追问")

    result = await db.execute(
        select(InterviewQuestion).where(
            InterviewQuestion.interview_id == interview_id,
            InterviewQuestion.question_number == question_number
        )
    )
    question = result.scalar_one_or_none()
    
    if not question:
        raise HTTPException(status_code=404, detail="问题不存在")

    llm_provider = get_llm_provider()
    messages = generate_follow_up_prompt(
        question.question_content,
        follow_up_data.user_answer
    )
    follow_up_question = await llm_provider.generate(messages)

    return {
        "success": True,
        "data": {"follow_up_question": follow_up_question}
    }

@router.post("/{interview_id}/questions/{question_number}/sample-answer", response_model=dict)
async def generate_sample_answer(
    interview_id: int,
    question_number: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(Interview).where(
            Interview.id == interview_id,
            Interview.user_id == current_user.id
        )
    )
    interview = result.scalar_one_or_none()
    
    if not interview:
        raise HTTPException(status_code=404, detail="面试不存在")

    result = await db.execute(
        select(InterviewQuestion).where(
            InterviewQuestion.interview_id == interview_id,
            InterviewQuestion.question_number == question_number
        )
    )
    question = result.scalar_one_or_none()
    
    if not question:
        raise HTTPException(status_code=404, detail="问题不存在")

    llm_provider = get_llm_provider()
    messages = generate_sample_answer_prompt(
        question.question_content,
        interview.interview_type
    )
    sample_answer = await llm_provider.generate(messages)

    return {
        "success": True,
        "data": {"sample_answer": sample_answer}
    }

@router.post("/{interview_id}/execute-code", response_model=dict)
async def execute_code(
    interview_id: int,
    code_data: CodeExecutionRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(Interview).where(
            Interview.id == interview_id,
            Interview.user_id == current_user.id
        )
    )
    interview = result.scalar_one_or_none()
    
    if not interview:
        raise HTTPException(status_code=404, detail="面试不存在")

    from ..code_executor import get_code_executor
    code_executor = get_code_executor()
    result = await code_executor.execute(code_data.code, code_data.language, code_data.input_data)

    return {
        "success": True,
        "data": result
    }

@router.post("/{interview_id}/upload-video", response_model=dict)
async def upload_video_chunk(
    interview_id: int,
    file: UploadFile = File(...),
    chunk_index: int = Query(..., ge=0),
    is_last_chunk: bool = Query(False),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(Interview).where(
            Interview.id == interview_id,
            Interview.user_id == current_user.id
        )
    )
    interview = result.scalar_one_or_none()
    
    if not interview:
        raise HTTPException(status_code=404, detail="面试不存在")

    interview_dir = os.path.join(UPLOAD_DIR, f"interview_{interview_id}")
    os.makedirs(interview_dir, exist_ok=True)

    chunk_filename = os.path.join(interview_dir, f"chunk_{chunk_index}.webm")
    
    with open(chunk_filename, "wb") as buffer:
        content = await file.read()
        buffer.write(content)

    if is_last_chunk:
        final_filename = os.path.join(interview_dir, "recording.webm")
        with open(final_filename, "wb") as final_file:
            i = 0
            while True:
                chunk_file = os.path.join(interview_dir, f"chunk_{i}.webm")
                if not os.path.exists(chunk_file):
                    break
                with open(chunk_file, "rb") as cf:
                    final_file.write(cf.read())
                os.remove(chunk_file)
                i += 1
        
        interview.video_url = final_filename
        await db.commit()

    return {
        "success": True,
        "data": {"chunk_index": chunk_index, "is_last_chunk": is_last_chunk}
    }

@router.get("/{interview_id}/video")
async def get_interview_video(
    interview_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(Interview).where(
            Interview.id == interview_id,
            Interview.user_id == current_user.id
        )
    )
    interview = result.scalar_one_or_none()
    
    if not interview or not interview.video_url:
        raise HTTPException(status_code=404, detail="视频不存在")

    if not os.path.exists(interview.video_url):
        raise HTTPException(status_code=404, detail="视频文件不存在")

    return FileResponse(interview.video_url, media_type="video/webm")

@router.post("/{interview_id}/reassess", response_model=dict)
async def reassess_interview(
    interview_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(Interview).where(
            Interview.id == interview_id,
            Interview.user_id == current_user.id
        )
    )
    interview = result.scalar_one_or_none()
    
    if not interview:
        raise HTTPException(status_code=404, detail="面试不存在")

    if interview.status != InterviewStatus.COMPLETED:
        raise HTTPException(status_code=400, detail="面试尚未完成")

    result = await db.execute(
        select(InterviewQuestion).where(
            InterviewQuestion.interview_id == interview_id
        ).order_by(InterviewQuestion.question_number)
    )
    questions = result.scalars().all()

    scoring_service = get_scoring_service()
    
    all_qa = []
    for q in questions:
        scores = await scoring_service.score_answer(
            q.question_content,
            q.user_answer or "",
            interview.interview_type
        )
        q.scores = {k: v for k, v in scores.items() if k != "comment"}
        q.ai_comment = scores.get("comment", "")
        all_qa.append({
            "question": q.question_content,
            "answer": q.user_answer or "",
            "scores": q.scores
        })

    final_scores = scoring_service.calculate_final_scores(interview, [q.scores for q in questions])
    interview.final_score = final_scores
    interview.current_score = final_scores.get("total", 0)

    await db.commit()

    return {
        "success": True,
        "data": final_scores
    }
