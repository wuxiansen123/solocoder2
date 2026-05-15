from fastapi import APIRouter, Depends, UploadFile, File
import os
import aiofiles
from ..auth import get_current_user
from ..models import User
from ..resume_parser import get_resume_parser
from ..config import get_settings

settings = get_settings()
router = APIRouter(prefix="/resume", tags=["resume"])


@router.post("/upload", response_model=dict)
async def upload_resume(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user)
):
    if not file.filename.endswith('.pdf'):
        return {"success": False, "error": "只支持PDF格式文件"}

    resumes_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), '..', 'data', 'resumes')
    os.makedirs(resumes_dir, exist_ok=True)

    file_path = os.path.join(resumes_dir, f"user_{current_user.id}_{file.filename}")
    
    async with aiofiles.open(file_path, 'wb') as out_file:
        content = await file.read()
        await out_file.write(content)

    parser = get_resume_parser()
    result = parser.parse(file_path)

    return {
        "success": True,
        "data": result
    }
