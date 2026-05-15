from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc
from typing import List, Dict
import json
import secrets
from datetime import datetime, timedelta
from ..database import get_db
from ..models import Notification, User, Interview, ShareToken, ReportComment
from ..schemas import NotificationResponse
from ..auth import get_current_user

router = APIRouter(prefix="/notifications", tags=["notifications"])


class NotificationManager:
    def __init__(self):
        self.active_connections: Dict[int, WebSocket] = {}

    async def connect(self, websocket: WebSocket, user_id: int):
        await websocket.accept()
        self.active_connections[user_id] = websocket

    def disconnect(self, user_id: int):
        if user_id in self.active_connections:
            del self.active_connections[user_id]

    async def send_notification(self, user_id: int, message: dict):
        if user_id in self.active_connections:
            try:
                await self.active_connections[user_id].send_text(json.dumps(message, ensure_ascii=False))
            except:
                self.disconnect(user_id)


notification_manager = NotificationManager()


@router.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket, token: str = ""):
    user_id = None
    try:
        from jose import JWTError, jwt
        from ..config import get_settings
        settings = get_settings()
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        user_id = int(payload.get("sub"))
    except (JWTError, ValueError, TypeError):
        await websocket.close(code=1008)
        return

    await notification_manager.connect(websocket, user_id)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        notification_manager.disconnect(user_id)


@router.get("", response_model=dict)
async def get_notifications(
    page: int = 1,
    per_page: int = 20,
    unread_only: bool = False,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    query = select(Notification).where(Notification.user_id == current_user.id)

    if unread_only:
        query = query.where(Notification.is_read == False)

    query = query.order_by(desc(Notification.created_at))
    count_query = select(func.count()).select_from(query.subquery())

    total_result = await db.execute(count_query)
    total = total_result.scalar() or 0

    query = query.offset((page - 1) * per_page).limit(per_page)
    result = await db.execute(query)
    notifications = result.scalars().all()

    return {
        "success": True,
        "data": {
            "notifications": [NotificationResponse.from_orm(n) for n in notifications],
            "total": total,
            "page": page,
            "per_page": per_page
        }
    }


@router.get("/unread-count", response_model=dict)
async def get_unread_count(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(func.count(Notification.id)).where(
            Notification.user_id == current_user.id,
            Notification.is_read == False
        )
    )
    count = result.scalar() or 0

    return {"success": True, "data": {"unread_count": count}}


@router.post("/{notification_id}/read", response_model=dict)
async def mark_as_read(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(Notification).where(
            Notification.id == notification_id,
            Notification.user_id == current_user.id
        )
    )
    notification = result.scalar_one_or_none()

    if not notification:
        raise HTTPException(status_code=404, detail="通知不存在")

    notification.is_read = True
    await db.commit()

    return {"success": True}


@router.post("/read-all", response_model=dict)
async def mark_all_as_read(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(Notification).where(
            Notification.user_id == current_user.id,
            Notification.is_read == False
        )
    )
    notifications = result.scalars().all()

    for n in notifications:
        n.is_read = True

    await db.commit()

    return {"success": True, "data": {"marked_count": len(notifications)}}


@router.post("/interviews/{interview_id}/share", response_model=dict)
async def create_share_link(
    interview_id: int,
    expires_in_days: int = 7,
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

    existing = await db.execute(
        select(ShareToken).where(ShareToken.interview_id == interview_id)
    )
    existing_token = existing.scalar_one_or_none()

    if existing_token:
        await db.delete(existing_token)

    token = secrets.token_urlsafe(32)
    expires_at = datetime.utcnow() + timedelta(days=expires_in_days)

    share_token = ShareToken(
        interview_id=interview_id,
        token=token,
        created_by=current_user.id,
        expires_at=expires_at
    )
    db.add(share_token)
    await db.commit()

    return {
        "success": True,
        "data": {
            "share_token": token,
            "expires_at": expires_at.isoformat()
        }
    }


@router.get("/share/{token}", response_model=dict)
async def get_shared_interview(
    token: str,
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(ShareToken).where(ShareToken.token == token)
    )
    share_token = result.scalar_one_or_none()

    if not share_token:
        raise HTTPException(status_code=404, detail="分享链接无效")

    if share_token.expires_at and share_token.expires_at < datetime.utcnow():
        raise HTTPException(status_code=404, detail="分享链接已过期")

    result = await db.execute(
        select(Interview).where(Interview.id == share_token.interview_id)
    )
    interview = result.scalar_one_or_none()

    if not interview:
        raise HTTPException(status_code=404, detail="面试不存在")

    result = await db.execute(
        select(InterviewQuestion).where(InterviewQuestion.interview_id == interview.id)
    )
    questions = result.scalars().all()

    return {
        "success": True,
        "data": {
            "interview": {
                "id": interview.id,
                "target_position": interview.target_position,
                "final_score": interview.final_score,
                "created_at": interview.created_at.isoformat()
            },
            "questions": [
                {
                    "id": q.id,
                    "question_content": q.question_content,
                    "user_answer": q.user_answer,
                    "scores": q.scores,
                    "ai_comment": q.ai_comment
                }
                for q in questions
            ]
        }
    }


@router.post("/interviews/{interview_id}/comments", response_model=dict)
async def add_comment(
    interview_id: int,
    comment_data: dict,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    question_index = comment_data.get("question_index")
    content = comment_data.get("content")

    comment = ReportComment(
        interview_id=interview_id,
        question_index=question_index,
        comment_content=content,
        commenter_id=current_user.id
    )
    db.add(comment)
    await db.commit()
    await db.refresh(comment)

    result = await db.execute(
        select(Interview).where(Interview.id == interview_id)
    )
    interview = result.scalar_one_or_none()

    if interview and interview.user_id != current_user.id:
        notification = Notification(
            user_id=interview.user_id,
            type="comment",
            title="收到新的面试官评语",
            content={"interview_id": interview_id, "question_index": question_index},
            related_id=interview_id
        )
        db.add(notification)
        await db.commit()
        await notification_manager.send_notification(
            interview.user_id,
            {
                "type": "notification",
                "data": {
                    "title": "收到新的面试官评语",
                    "interview_id": interview_id
                }
            }
        )

    return {"success": True, "data": {"comment_id": comment.id}}


@router.get("/interviews/{interview_id}/comments", response_model=dict)
async def get_comments(
    interview_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(ReportComment)
        .where(ReportComment.interview_id == interview_id)
        .order_by(ReportComment.created_at)
    )
    comments = result.scalars().all()

    return {
        "success": True,
        "data": [
            {
                "id": c.id,
                "question_index": c.question_index,
                "content": c.comment_content,
                "reply": c.reply_content,
                "created_at": c.created_at.isoformat()
            }
            for c in comments
        ]
    }


@router.post("/comments/{comment_id}/reply", response_model=dict)
async def reply_to_comment(
    comment_id: int,
    reply_data: dict,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(ReportComment).where(ReportComment.id == comment_id)
    )
    comment = result.scalar_one_or_none()

    if not comment:
        raise HTTPException(status_code=404, detail="评论不存在")

    comment.reply_content = reply_data.get("reply")
    await db.commit()

    return {"success": True}


from sqlalchemy import func
from ..models import InterviewQuestion
