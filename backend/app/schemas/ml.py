from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime


class ResumeAnalyzeRequest(BaseModel):
    job_description: Optional[str] = None


class ResumeScoreOut(BaseModel):
    id: int
    student_id: int
    ats_score: float
    breakdown: Optional[dict] = {}
    suggestions: Optional[list] = []
    skills: Optional[list] = []
    missing_keywords: Optional[list] = []
    verdict: Optional[str] = "Low Match"
    word_count: Optional[int] = None
    contact_info: Optional[dict] = None
    scored_at: Optional[datetime] = None
    resume_text: Optional[str] = None

    class Config:
        from_attributes = True


class ResumeAuditRequest(BaseModel):
    resume_text: str
    conversation: List[dict] = []


class InterviewStartRequest(BaseModel):
    role_target: str  # e.g. "Software Developer", "Data Analyst"
    # Note: when uploading files, we use Form() not JSON.


class InterviewAnswerRequest(BaseModel):
    answer: str


class InterviewReportOut(BaseModel):
    id: int
    role_target: str
    transcript: Optional[list] = []
    scores: Optional[dict] = {}
    status: str
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# --- Gemini Output Schemas ---
class ParsedResume(BaseModel):
    name: str
    skills: List[str]
    experience_summary: str
    key_projects: List[str]


class GeneratedQuestion(BaseModel):
    question: str
    category: str  # e.g., "Technical", "Behavioral"
    expected_concepts: List[str]


class InterviewQuestionSet(BaseModel):
    questions: List[GeneratedQuestion]


class InterviewFeedback(BaseModel):
    overall_score: int
    technical_accuracy_score: int
    communication_score: int
    positive_feedback: str
    constructive_improvements: str



class GDStartRequest(BaseModel):
    topic: Optional[str] = None  # If None, random topic
    description: Optional[str] = None
    points: List[str] = []


class CompanyAnalyzeRequest(BaseModel):
    company_name: str


class GDTurnRequest(BaseModel):
    text: str


class GDReportOut(BaseModel):
    id: int
    topic: str
    transcript: Optional[list] = []
    scores: Optional[dict] = {}
    status: str
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class AptitudeQuestionOut(BaseModel):
    id: int
    question: str
    options: List[str]
    category: str
    difficulty: str


class AptitudeSubmitRequest(BaseModel):
    category: str
    answers: dict  # {question_id: selected_answer}
    time_taken_seconds: Optional[int] = None


class AptitudeResultOut(BaseModel):
    score: int
    total: int
    percentage: float
    correct_answers: dict
    explanations: dict


class ReadinessOut(BaseModel):
    resume_pct: float = 0.0
    interview_pct: float = 0.0
    gd_pct: float = 0.0
    aptitude_pct: float = 0.0
    overall: float = 0.0

    class Config:
        from_attributes = True


class AnnouncementCreate(BaseModel):
    title: str
    message: str
    drive_id: Optional[int] = None
    target_group: Optional[str] = "all"


class AnnouncementOut(BaseModel):
    id: int
    title: str
    message: str
    drive_id: Optional[int] = None
    target_group: Optional[str] = None
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class NotificationOut(BaseModel):
    id: int
    title: Optional[str] = None
    message: str
    type: str = "info"
    read: bool = False
    link: Optional[str] = None
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True
