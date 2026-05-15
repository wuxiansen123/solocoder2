from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .config import get_settings
from .database import engine, Base
from .api import auth, resume, interviews, websocket, organizations, question_bank, analytics, notifications, code_exec

settings = get_settings()

app = FastAPI(title="AI智能面试训练平台 - 企业版")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def startup():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


app.include_router(auth.router, prefix="/api")
app.include_router(resume.router, prefix="/api")
app.include_router(interviews.router, prefix="/api")
app.include_router(organizations.router, prefix="/api")
app.include_router(question_bank.router, prefix="/api")
app.include_router(analytics.router, prefix="/api")
app.include_router(notifications.router, prefix="/api")
app.include_router(code_exec.router, prefix="/api")
app.include_router(websocket.router)


@app.get("/")
async def root():
    return {"message": "AI智能面试训练平台 API"}


@app.get("/health")
async def health_check():
    return {"status": "healthy"}
