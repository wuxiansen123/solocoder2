from pydantic import BaseModel, EmailStr, Field
from typing import Optional, List, Dict, Any
from datetime import datetime
from .models import InterviewType, InterviewStatus, QuestionStatus, OrganizationRole


class UserBase(BaseModel):
    email: Optional[EmailStr] = None
    phone: Optional[str] = None
    nickname: Optional[str] = None
    education: Optional[str] = None
    experience_years: Optional[int] = 0
    target_position: Optional[str] = None


class UserCreate(UserBase):
    password: str = Field(..., min_length=6)


class UserLogin(BaseModel):
    email: Optional[EmailStr] = None
    phone: Optional[str] = None
    password: str


class UserUpdate(UserBase):
    pass


class UserResponse(UserBase):
    id: int
    total_interviews: int
    average_score: float
    created_at: datetime
    last_login: Optional[datetime]

    class Config:
        from_attributes = True


class Token(BaseModel):
    access_token: str
    token_type: str
    user: UserResponse


class ResumeParseResult(BaseModel):
    skills: List[str]
    companies: List[str]
    education: List[str]
    raw_text: str


class InterviewBase(BaseModel):
    interview_type: InterviewType
    target_position: str
    job_description: str


class InterviewCreate(InterviewBase):
    pass


class InterviewQuestionCreate(BaseModel):
    question_content: str
    question_type: str


class InterviewResponse(BaseModel):
    id: int
    interview_type: InterviewType
    target_position: str
    job_description: str
    status: InterviewStatus
    total_questions: int
    completed_questions: int
    current_score: float
    final_score: Optional[Dict[str, Any]]
    started_at: Optional[datetime]
    ended_at: Optional[datetime]
    created_at: datetime

    class Config:
        from_attributes = True


class InterviewQuestionResponse(BaseModel):
    id: int
    question_number: int
    question_content: str
    question_type: str
    user_answer: Optional[str]
    scores: Optional[Dict[str, int]]
    ai_comment: Optional[str]
    status: QuestionStatus

    class Config:
        from_attributes = True


class InterviewListResponse(BaseModel):
    interviews: List[InterviewResponse]
    total: int
    page: int
    per_page: int


class SubmitAnswerRequest(BaseModel):
    answer: str


class ScoringResult(BaseModel):
    completeness: int
    clarity: int
    depth: int
    fluency: int
    comment: str


class InterviewReportResponse(BaseModel):
    user: UserResponse
    interview: InterviewResponse
    questions: List[InterviewQuestionResponse]
    overall_scores: Dict[str, float]
    strengths: List[str]
    improvements: List[str]
    recommendations: List[str]


class OrganizationCreate(BaseModel):
    name: str
    size: Optional[str] = None
    industry: Optional[str] = None


class OrganizationResponse(BaseModel):
    id: int
    name: str
    size: Optional[str]
    industry: Optional[str]
    creator_id: int
    created_at: datetime

    class Config:
        from_attributes = True


class OrganizationMemberResponse(BaseModel):
    id: int
    organization_id: int
    user_id: int
    role: OrganizationRole
    joined_at: datetime

    class Config:
        from_attributes = True


class InviteMemberRequest(BaseModel):
    email: EmailStr
    role: OrganizationRole


class InterviewTemplateCreate(BaseModel):
    name: str
    description: Optional[str] = None
    interview_type: str
    questions: List[Dict[str, Any]]
    scoring_weights: Optional[Dict[str, float]] = None
    passing_score: float = 60.0
    is_public: bool = False


class InterviewTemplateResponse(BaseModel):
    id: int
    name: str
    description: Optional[str]
    interview_type: str
    passing_score: float
    is_public: bool
    created_at: datetime
    updated_at: Optional[datetime]

    class Config:
        from_attributes = True


class QuestionBankCreate(BaseModel):
    question_content: str
    question_type: str = "text"
    position_category: Optional[str] = None
    difficulty_level: str = "medium"
    tags: Optional[List[str]] = None
    coding_language: Optional[str] = None
    choice_options: Optional[List[str]] = None
    correct_answer: Optional[str] = None
    reference_answer: Optional[str] = None


class QuestionBankResponse(BaseModel):
    id: int
    question_content: str
    question_type: str
    position_category: Optional[str]
    difficulty_level: str
    tags: Optional[List[str]]
    use_count: int
    like_count: int
    is_favorite: bool = False

    class Config:
        from_attributes = True


class CodeExecutionRequest(BaseModel):
    code: str
    language: str
    input: Optional[str] = None


class CodeExecutionResponse(BaseModel):
    output: str
    error: Optional[str]
    execution_time: float


class NotificationResponse(BaseModel):
    id: int
    type: str
    title: str
    content: Optional[Dict[str, Any]]
    is_read: bool
    related_id: Optional[int]
    created_at: datetime

    class Config:
        from_attributes = True
