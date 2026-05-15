from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from datetime import datetime, timedelta
import secrets
from typing import List
from ..database import get_db
from ..models import (
    Organization, OrganizationMember, OrganizationRole,
    User, Interview, InterviewTemplate, UserSkillSnapshot
)
from ..schemas import (
    OrganizationCreate, OrganizationResponse, OrganizationMemberResponse,
    InterviewTemplateCreate, InterviewTemplateResponse, InviteMemberRequest
)
from ..auth import get_current_user

router = APIRouter(prefix="/organizations", tags=["organizations"])


@router.post("", response_model=dict)
async def create_organization(
    org_data: OrganizationCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    new_org = Organization(
        name=org_data.name,
        size=org_data.size,
        industry=org_data.industry,
        creator_id=current_user.id
    )
    db.add(new_org)
    await db.flush()

    membership = OrganizationMember(
        organization_id=new_org.id,
        user_id=current_user.id,
        role=OrganizationRole.ADMIN
    )
    db.add(membership)
    await db.commit()
    await db.refresh(new_org)

    return {"success": True, "data": OrganizationResponse.from_orm(new_org)}


@router.get("", response_model=dict)
async def get_user_organizations(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(Organization)
        .join(OrganizationMember)
        .where(OrganizationMember.user_id == current_user.id)
    )
    organizations = result.scalars().all()

    return {
        "success": True,
        "data": [OrganizationResponse.from_orm(org) for org in organizations]
    }


@router.get("/{organization_id}", response_model=dict)
async def get_organization_detail(
    organization_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == organization_id,
            OrganizationMember.user_id == current_user.id
        )
    )
    membership = result.scalar_one_or_none()

    if not membership:
        raise HTTPException(status_code=403, detail="无权限访问该组织")

    result = await db.execute(
        select(Organization).where(Organization.id == organization_id)
    )
    organization = result.scalar_one_or_none()

    return {"success": True, "data": OrganizationResponse.from_orm(organization)}


@router.post("/{organization_id}/invite", response_model=dict)
async def invite_member(
    organization_id: int,
    invite_data: InviteMemberRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == organization_id,
            OrganizationMember.user_id == current_user.id,
            OrganizationMember.role == OrganizationRole.ADMIN
        )
    )
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=403, detail="只有管理员可以邀请成员")

    from ..models import Invitation

    token = secrets.token_urlsafe(32)
    invitation = Invitation(
        organization_id=organization_id,
        inviter_id=current_user.id,
        email=invite_data.email,
        role=invite_data.role,
        token=token,
        expires_at=datetime.utcnow() + timedelta(days=7)
    )
    db.add(invitation)
    await db.commit()

    return {"success": True, "data": {"invite_token": token, "email": invite_data.email}}


@router.get("/{organization_id}/members", response_model=dict)
async def get_organization_members(
    organization_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == organization_id,
            OrganizationMember.user_id == current_user.id
        )
    )
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=403, detail="无权限访问")

    result = await db.execute(
        select(OrganizationMember, User)
        .join(User)
        .where(OrganizationMember.organization_id == organization_id)
    )
    members_data = result.all()

    members = []
    for member, user in members_data:
        members.append({
            "id": member.id,
            "user_id": user.id,
            "email": user.email,
            "nickname": user.nickname,
            "role": member.role.value,
            "joined_at": member.joined_at.isoformat() if member.joined_at else None
        })

    return {"success": True, "data": members}


@router.get("/{organization_id}/statistics", response_model=dict)
async def get_organization_statistics(
    organization_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == organization_id,
            OrganizationMember.user_id == current_user.id
        )
    )
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=403, detail="无权限访问")

    total_interviews = await db.execute(
        select(func.count(Interview.id)).where(
            Interview.organization_id == organization_id,
            Interview.status == "completed"
        )
    )
    total_interviews_count = total_interviews.scalar() or 0

    thirty_days_ago = datetime.utcnow() - timedelta(days=30)
    daily_stats = await db.execute(
        select(
            func.date(Interview.created_at),
            func.avg(Interview.current_score)
        )
        .where(
            Interview.organization_id == organization_id,
            Interview.status == "completed",
            Interview.created_at >= thirty_days_ago
        )
        .group_by(func.date(Interview.created_at))
        .order_by(func.date(Interview.created_at))
    )
    daily_scores = daily_stats.all()

    avg_trend = [
        {"date": date.isoformat() if hasattr(date, 'isoformat') else str(date), "score": float(score or 0)}
        for date, score in daily_scores
    ]

    members_result = await db.execute(
        select(UserSkillSnapshot)
        .join(User)
        .join(OrganizationMember, OrganizationMember.user_id == User.id)
        .where(OrganizationMember.organization_id == organization_id)
        .order_by(UserSkillSnapshot.created_at.desc())
        .limit(100)
    )
    snapshots = members_result.scalars().all()

    if snapshots:
        dimensions = ["completeness", "clarity", "depth", "fluency", "confidence"]
        avg_dimensions = {}
        for dim in dimensions:
            scores = [
                s.dimension_scores.get(dim, 0)
                for s in snapshots
                if s.dimension_scores and isinstance(s.dimension_scores, dict)
            ]
            avg_dimensions[dim] = sum(scores) / len(scores) if scores else 0
    else:
        avg_dimensions = {
            "completeness": 0, "clarity": 0, "depth": 0, "fluency": 0, "confidence": 0
        }

    members_count = await db.execute(
        select(func.count(OrganizationMember.id)).where(
            OrganizationMember.organization_id == organization_id
        )
    )
    total_members = members_count.scalar() or 0

    active_interviews = await db.execute(
        select(func.count(Interview.id)).where(
            Interview.organization_id == organization_id,
            Interview.status == "ongoing"
        )
    )
    active_count = active_interviews.scalar() or 0

    return {
        "success": True,
        "data": {
            "total_interviews": total_interviews_count,
            "total_members": total_members,
            "active_interviews": active_count,
            "score_trend": avg_trend,
            "avg_dimensions": avg_dimensions
        }
    }


@router.post("/{organization_id}/templates", response_model=dict)
async def create_interview_template(
    organization_id: int,
    template_data: InterviewTemplateCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == organization_id,
            OrganizationMember.user_id == current_user.id,
            OrganizationMember.role.in_([OrganizationRole.ADMIN, OrganizationRole.INTERVIEWER])
        )
    )
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=403, detail="无权限创建模板")

    template = InterviewTemplate(
        organization_id=organization_id,
        creator_id=current_user.id,
        name=template_data.name,
        description=template_data.description,
        interview_type=template_data.interview_type,
        questions=template_data.questions,
        scoring_weights=template_data.scoring_weights,
        passing_score=template_data.passing_score,
        is_public=template_data.is_public
    )
    db.add(template)
    await db.commit()
    await db.refresh(template)

    return {"success": True, "data": InterviewTemplateResponse.from_orm(template)}


@router.get("/{organization_id}/templates", response_model=dict)
async def get_organization_templates(
    organization_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == organization_id,
            OrganizationMember.user_id == current_user.id
        )
    )
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=403, detail="无权限访问")

    result = await db.execute(
        select(InterviewTemplate).where(
            (InterviewTemplate.organization_id == organization_id) |
            (InterviewTemplate.is_public == True)
        )
    )
    templates = result.scalars().all()

    return {
        "success": True,
        "data": [InterviewTemplateResponse.from_orm(t) for t in templates]
    }


@router.post("/{organization_id}/assign-interview", response_model=dict)
async def assign_interview_task(
    organization_id: int,
    assignment_data: dict,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == organization_id,
            OrganizationMember.user_id == current_user.id,
            OrganizationMember.role.in_([OrganizationRole.ADMIN, OrganizationRole.INTERVIEWER])
        )
    )
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=403, detail="无权限分配面试")

    candidate_id = assignment_data.get("candidate_id")
    template_id = assignment_data.get("template_id")
    deadline = assignment_data.get("deadline")

    result = await db.execute(
        select(InterviewTemplate).where(InterviewTemplate.id == template_id)
    )
    template = result.scalar_one_or_none()
    if not template:
        raise HTTPException(status_code=404, detail="模板不存在")

    interview = Interview(
        user_id=candidate_id,
        assigned_by=current_user.id,
        organization_id=organization_id,
        template_id=template_id,
        interview_type=template.interview_type,
        target_position=template.name,
        job_description=template.description or "",
        status="pending",
        deadline=datetime.fromisoformat(deadline) if deadline else None
    )
    db.add(interview)
    await db.flush()

    questions_data = template.questions or []
    for i, q_data in enumerate(questions_data):
        from ..models import InterviewQuestion, QuestionType
        question = InterviewQuestion(
            interview_id=interview.id,
            question_number=i + 1,
            question_content=q_data.get("content", ""),
            question_type=QuestionType(q_data.get("type", "text")),
            coding_language=q_data.get("language"),
            choice_options=q_data.get("options"),
            correct_answer=q_data.get("correct_answer")
        )
        db.add(question)

    interview.total_questions = len(questions_data)
    await db.commit()

    from ..models import Notification, NotificationType
    notification = Notification(
        user_id=candidate_id,
        type=NotificationType.TASK_ASSIGNED,
        title="新面试任务",
        content={"interview_id": interview.id, "template_name": template.name},
        related_id=interview.id
    )
    db.add(notification)
    await db.commit()

    return {"success": True, "data": {"interview_id": interview.id}}
