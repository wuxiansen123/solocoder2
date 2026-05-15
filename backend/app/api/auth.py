from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from datetime import datetime
from ..database import get_db
from ..models import User
from ..schemas import UserCreate, UserLogin, UserResponse, Token, UserUpdate
from ..auth import get_password_hash, verify_password, create_access_token, get_current_user

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=dict)
async def register(user_data: UserCreate, db: AsyncSession = Depends(get_db)):
    if not user_data.email and not user_data.phone:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="邮箱或手机号至少填写一项"
        )

    if user_data.email:
        result = await db.execute(select(User).where(User.email == user_data.email))
        if result.scalar_one_or_none():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="该邮箱已被注册"
            )

    if user_data.phone:
        result = await db.execute(select(User).where(User.phone == user_data.phone))
        if result.scalar_one_or_none():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="该手机号已被注册"
            )

    hashed_password = get_password_hash(user_data.password)
    new_user = User(
        email=user_data.email,
        phone=user_data.phone,
        password_hash=hashed_password,
        nickname=user_data.nickname or (user_data.email.split('@')[0] if user_data.email else user_data.phone),
        education=user_data.education,
        experience_years=user_data.experience_years,
        target_position=user_data.target_position
    )

    db.add(new_user)
    await db.commit()
    await db.refresh(new_user)

    return {"success": True, "message": "注册成功"}


@router.post("/login", response_model=dict)
async def login(login_data: UserLogin, db: AsyncSession = Depends(get_db)):
    if not login_data.email and not login_data.phone:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="请输入邮箱或手机号"
        )

    query = select(User)
    if login_data.email:
        query = query.where(User.email == login_data.email)
    else:
        query = query.where(User.phone == login_data.phone)

    result = await db.execute(query)
    user = result.scalar_one_or_none()

    if not user or not verify_password(login_data.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="邮箱/手机号或密码错误"
        )

    user.last_login = datetime.utcnow()
    await db.commit()
    await db.refresh(user)

    access_token = create_access_token(data={"sub": str(user.id)})
    user_response = UserResponse.from_orm(user)

    return {
        "success": True,
        "data": {
            "access_token": access_token,
            "token_type": "bearer",
            "user": user_response
        }
    }


@router.get("/me", response_model=dict)
async def get_current_user_info(current_user: User = Depends(get_current_user)):
    return {
        "success": True,
        "data": UserResponse.from_orm(current_user)
    }


@router.put("/me", response_model=dict)
async def update_user(
    user_update: UserCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    if user_update.nickname:
        current_user.nickname = user_update.nickname
    if user_update.education:
        current_user.education = user_update.education
    if user_update.experience_years is not None:
        current_user.experience_years = user_update.experience_years
    if user_update.target_position:
        current_user.target_position = user_update.target_position

    await db.commit()
    await db.refresh(current_user)

    return {
        "success": True,
        "data": UserResponse.from_orm(current_user)
    }
