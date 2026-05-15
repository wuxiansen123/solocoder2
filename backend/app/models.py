from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey, JSON, Enum, Float, Boolean
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from .database import Base
import enum


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True, nullable=True)
    phone = Column(String, unique=True, index=True, nullable=True)
    password_hash = Column(String, nullable=False)
    nickname = Column(String)
    education = Column(String)
    experience_years = Column(Integer, default=0)
    target_position = Column(String)
    avatar_url = Column(String)
    total_interviews = Column(Integer, default=0)
    average_score = Column(Float, default=0.0)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    last_login = Column(DateTime(timezone=True), onupdate=func.now())

    interviews = relationship("Interview", back_populates="user")
    organization_memberships = relationship("OrganizationMember", back_populates="user")
    created_organizations = relationship("Organization", back_populates="creator")
    favorites = relationship("UserFavorite", back_populates="user")
    skill_snapshots = relationship("UserSkillSnapshot", back_populates="user")
    received_notifications = relationship("Notification", back_populates="user")


class Organization(Base):
    __tablename__ = "organizations"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    size = Column(String)
    industry = Column(String)
    creator_id = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    creator = relationship("User", back_populates="created_organizations")
    members = relationship("OrganizationMember", back_populates="organization")
    interview_templates = relationship("InterviewTemplate", back_populates="organization")


class OrganizationRole(str, enum.Enum):
    ADMIN = "admin"
    INTERVIEWER = "interviewer"
    CANDIDATE = "candidate"


class OrganizationMember(Base):
    __tablename__ = "organization_members"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"))
    user_id = Column(Integer, ForeignKey("users.id"))
    role = Column(Enum(OrganizationRole), nullable=False)
    invited_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    joined_at = Column(DateTime(timezone=True), server_default=func.now())

    organization = relationship("Organization", back_populates="members")
    user = relationship("User", foreign_keys=[user_id], back_populates="organization_memberships")


class InterviewTemplate(Base):
    __tablename__ = "interview_templates"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=True)
    creator_id = Column(Integer, ForeignKey("users.id"))
    name = Column(String, nullable=False)
    description = Column(Text)
    interview_type = Column(String)
    questions = Column(JSON)
    scoring_weights = Column(JSON)
    passing_score = Column(Float, default=60.0)
    is_public = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    organization = relationship("Organization", back_populates="interview_templates")


class InterviewStatus(str, enum.Enum):
    PENDING = "pending"
    ONGOING = "ongoing"
    COMPLETED = "completed"


class InterviewType(str, enum.Enum):
    TECHNICAL = "technical"
    BEHAVIORAL = "behavioral"
    GENERAL = "general"


class InterviewMode(str, enum.Enum):
    NORMAL = "normal"
    PRESSURE = "pressure"
    TIMEBOXED = "timeboxed"


class Interview(Base):
    __tablename__ = "interviews"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    assigned_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=True)
    template_id = Column(Integer, ForeignKey("interview_templates.id"), nullable=True)
    interview_type = Column(Enum(InterviewType))
    mode = Column(Enum(InterviewMode), default=InterviewMode.NORMAL)
    target_position = Column(String)
    job_description = Column(Text)
    status = Column(Enum(InterviewStatus), default=InterviewStatus.PENDING)
    total_questions = Column(Integer, default=0)
    completed_questions = Column(Integer, default=0)
    current_score = Column(Float, default=0.0)
    final_score = Column(JSON)
    voice_analysis = Column(JSON)
    keyword_hits = Column(JSON)
    started_at = Column(DateTime(timezone=True))
    ended_at = Column(DateTime(timezone=True))
    deadline = Column(DateTime(timezone=True), nullable=True)
    video_path = Column(String)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    user = relationship("User", back_populates="interviews")
    questions = relationship("InterviewQuestion", back_populates="interview")
    share_token = relationship("ShareToken", back_populates="interview", uselist=False)


class QuestionType(str, enum.Enum):
    TEXT = "text"
    CODING = "coding"
    DESIGN = "design"
    CHOICE = "choice"
    STRESS = "stress"


class QuestionStatus(str, enum.Enum):
    PENDING = "pending"
    ANSWERED = "answered"
    SKIPPED = "skipped"


class InterviewQuestion(Base):
    __tablename__ = "interview_questions"

    id = Column(Integer, primary_key=True, index=True)
    interview_id = Column(Integer, ForeignKey("interviews.id"))
    question_number = Column(Integer)
    question_content = Column(Text)
    question_type = Column(Enum(QuestionType), default=QuestionType.TEXT)
    coding_language = Column(String)
    choice_options = Column(JSON)
    correct_answer = Column(String)
    user_answer = Column(Text)
    code_output = Column(Text)
    design_data = Column(JSON)
    answer_duration = Column(Integer)
    scores = Column(JSON)
    ai_comment = Column(Text)
    exemplary_answer = Column(Text)
    status = Column(Enum(QuestionStatus), default=QuestionStatus.PENDING)
    follow_up_count = Column(Integer, default=0)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    interview = relationship("Interview", back_populates="questions")


class QuestionBankStatus(str, enum.Enum):
    PUBLIC = "public"
    PRIVATE = "private"
    PENDING = "pending"


class QuestionBank(Base):
    __tablename__ = "question_bank"

    id = Column(Integer, primary_key=True, index=True)
    question_content = Column(Text, nullable=False)
    question_type = Column(Enum(QuestionType), default=QuestionType.TEXT)
    position_category = Column(String)
    difficulty_level = Column(String)
    tags = Column(JSON)
    coding_language = Column(String)
    choice_options = Column(JSON)
    correct_answer = Column(Text)
    reference_answer = Column(Text)
    use_count = Column(Integer, default=0)
    like_count = Column(Integer, default=0)
    creator_id = Column(Integer, ForeignKey("users.id"))
    status = Column(Enum(QuestionBankStatus), default=QuestionBankStatus.PRIVATE)
    search_vector = Column(Text)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class UserFavorite(Base):
    __tablename__ = "user_favorites"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    question_id = Column(Integer, ForeignKey("question_bank.id"))
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    user = relationship("User", back_populates="favorites")


class UserSkillSnapshot(Base):
    __tablename__ = "user_skill_snapshots"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    dimension_scores = Column(JSON)
    overall_score = Column(Float)
    interview_id = Column(Integer, ForeignKey("interviews.id"))
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    user = relationship("User", back_populates="skill_snapshots")


class NotificationType(str, enum.Enum):
    INTERVIEW_COMPLETE = "interview_complete"
    REPORT_READY = "report_ready"
    TASK_ASSIGNED = "task_assigned"
    REMINDER = "reminder"
    COMMENT = "comment"
    INVITATION = "invitation"


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    type = Column(Enum(NotificationType), nullable=False)
    title = Column(String, nullable=False)
    content = Column(JSON)
    is_read = Column(Boolean, default=False)
    related_id = Column(Integer)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    user = relationship("User", back_populates="received_notifications")


class ReportComment(Base):
    __tablename__ = "report_comments"

    id = Column(Integer, primary_key=True, index=True)
    interview_id = Column(Integer, ForeignKey("interviews.id"))
    question_index = Column(Integer)
    comment_content = Column(Text)
    commenter_id = Column(Integer, ForeignKey("users.id"))
    reply_content = Column(Text)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class ShareToken(Base):
    __tablename__ = "share_tokens"

    id = Column(Integer, primary_key=True, index=True)
    interview_id = Column(Integer, ForeignKey("interviews.id"))
    token = Column(String, unique=True, nullable=False)
    created_by = Column(Integer, ForeignKey("users.id"))
    expires_at = Column(DateTime(timezone=True))
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    interview = relationship("Interview", back_populates="share_token")


class Invitation(Base):
    __tablename__ = "invitations"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"))
    inviter_id = Column(Integer, ForeignKey("users.id"))
    email = Column(String, nullable=False)
    role = Column(Enum(OrganizationRole), nullable=False)
    token = Column(String, unique=True, nullable=False)
    is_used = Column(Boolean, default=False)
    expires_at = Column(DateTime(timezone=True))
    created_at = Column(DateTime(timezone=True), server_default=func.now())
