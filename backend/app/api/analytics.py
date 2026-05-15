from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from typing import List, Optional
from ..database import get_db
from ..models import User, Interview, UserSkillSnapshot, InterviewStatus
from ..auth import get_current_user

router = APIRouter(prefix="/analytics", tags=["analytics"])


@router.get("/personal/growth", response_model=dict)
async def get_personal_growth(
    limit: int = Query(30, ge=5, le=100),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(UserSkillSnapshot)
        .where(UserSkillSnapshot.user_id == current_user.id)
        .order_by(UserSkillSnapshot.created_at.desc())
        .limit(limit)
    )
    snapshots = result.scalars().all()

    snapshots.reverse()

    growth_data = []
    for snapshot in snapshots:
        dimension_scores = snapshot.dimension_scores or {}
        growth_data.append({
            "date": snapshot.created_at.isoformat(),
            "overall_score": snapshot.overall_score,
            "completeness": dimension_scores.get("completeness", 0),
            "clarity": dimension_scores.get("clarity", 0),
            "depth": dimension_scores.get("depth", 0),
            "fluency": dimension_scores.get("fluency", 0),
            "confidence": dimension_scores.get("confidence", 5)
        })

    return {
        "success": True,
        "data": {
            "growth_history": growth_data,
            "total_interviews": len(snapshots)
        }
    }


@router.get("/personal/weaknesses", response_model=dict)
async def get_personal_weaknesses(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(UserSkillSnapshot)
        .where(UserSkillSnapshot.user_id == current_user.id)
        .order_by(UserSkillSnapshot.created_at.desc())
        .limit(10)
    )
    snapshots = result.scalars().all()

    if not snapshots:
        return {
            "success": True,
            "data": {
                "weaknesses": [],
                "recommendations": []
            }
        }

    dimensions = ["completeness", "clarity", "depth", "fluency", "confidence"]
    avg_scores = {}

    for dim in dimensions:
        scores = []
        for s in snapshots:
            d_scores = s.dimension_scores or {}
            scores.append(d_scores.get(dim, 5))
        avg_scores[dim] = sum(scores) / len(scores) if scores else 5

    dimension_names = {
        "completeness": "内容完整性",
        "clarity": "逻辑清晰度",
        "depth": "专业深度",
        "fluency": "表达流畅度",
        "confidence": "自信心"
    }

    sorted_dims = sorted(avg_scores.items(), key=lambda x: x[1])
    weaknesses = []
    for dim, score in sorted_dims[:3]:
        if score < 7:
            weaknesses.append({
                "dimension": dim,
                "name": dimension_names[dim],
                "score": round(score, 1),
                "recommendation": _get_recommendation(dim)
            })

    return {
        "success": True,
        "data": {
            "weaknesses": weaknesses,
            "avg_scores": avg_scores
        }
    }


def _get_recommendation(dimension: str) -> str:
    recommendations = {
        "completeness": "建议回答问题时采用STAR原则，确保涵盖情境、任务、行动和结果四个方面。",
        "clarity": "建议回答前先梳理逻辑框架，可以先列出要点再逐条展开，确保条理清晰。",
        "depth": "建议深入学习专业领域知识，多准备一些技术细节和项目案例，展示深度思考能力。",
        "fluency": "建议多练习口头表达，可以先写逐字稿再脱稿练习，提高表达流畅度。",
        "confidence": "建议通过模拟面试增强自信，注意语速语调，多用肯定语气回答问题。"
    }
    return recommendations.get(dimension, "继续保持练习，全面提升面试能力。")


@router.get("/personal/position-match", response_model=dict)
async def get_position_match(
    position: str = Query(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(UserSkillSnapshot)
        .where(UserSkillSnapshot.user_id == current_user.id)
        .order_by(UserSkillSnapshot.created_at.desc())
        .limit(5)
    )
    snapshots = result.scalars().all()

    position_requirements = {
        "frontend": {
            "completeness": 7.5,
            "clarity": 7.0,
            "depth": 8.5,
            "fluency": 6.5,
            "confidence": 7.0
        },
        "backend": {
            "completeness": 7.5,
            "clarity": 7.5,
            "depth": 8.0,
            "fluency": 6.0,
            "confidence": 7.0
        },
        "data": {
            "completeness": 7.0,
            "clarity": 8.0,
            "depth": 8.5,
            "fluency": 6.0,
            "confidence": 7.5
        },
        "ai": {
            "completeness": 7.5,
            "clarity": 8.0,
            "depth": 9.0,
            "fluency": 6.5,
            "confidence": 7.5
        },
        "general": {
            "completeness": 7.0,
            "clarity": 7.0,
            "depth": 7.0,
            "fluency": 7.0,
            "confidence": 7.0
        }
    }

    req = position_requirements.get(position.lower(), position_requirements["general"])

    if snapshots:
        dimensions = ["completeness", "clarity", "depth", "fluency", "confidence"]
        user_scores = {}
        for dim in dimensions:
            scores = []
            for s in snapshots:
                d_scores = s.dimension_scores or {}
                scores.append(d_scores.get(dim, 5))
            user_scores[dim] = sum(scores) / len(scores) if scores else 5
    else:
        user_scores = {
            "completeness": 5.0,
            "clarity": 5.0,
            "depth": 5.0,
            "fluency": 5.0,
            "confidence": 5.0
        }

    match_scores = {}
    for dim in req.keys():
        user_score = user_scores.get(dim, 5)
        req_score = req.get(dim, 7)
        match = min(user_score / req_score * 100, 100)
        match_scores[dim] = round(match, 1)

    overall_match = sum(match_scores.values()) / len(match_scores)

    dimension_names = {
        "completeness": "内容完整",
        "clarity": "逻辑清晰",
        "depth": "专业深度",
        "fluency": "表达流畅",
        "confidence": "自信心"
    }

    radar_data = []
    for dim in req.keys():
        radar_data.append({
            "dimension": dimension_names[dim],
            "user_score": round(user_scores.get(dim, 5), 1),
            "required_score": req[dim],
            "match_percent": match_scores[dim]
        })

    return {
        "success": True,
        "data": {
            "position": position,
            "overall_match": round(overall_match, 1),
            "radar_data": radar_data
        }
    }


@router.get("/interview/compare", response_model=dict)
async def compare_interviews(
    interview_ids: str = Query(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    ids = [int(i) for i in interview_ids.split(",")][:5]

    comparison_data = []

    for interview_id in ids:
        result = await db.execute(
            select(Interview)
            .where(
                Interview.id == interview_id,
                Interview.user_id == current_user.id
            )
        )
        interview = result.scalar_one_or_none()

        if interview and interview.final_score:
            comparison_data.append({
                "interview_id": interview.id,
                "position": interview.target_position,
                "type": interview.interview_type.value if hasattr(interview.interview_type, 'value') else interview.interview_type,
                "final_score": interview.final_score
            })

    return {
        "success": True,
        "data": comparison_data
    }
