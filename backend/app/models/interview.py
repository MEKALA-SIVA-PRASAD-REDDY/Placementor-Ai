from sqlalchemy import Column, Integer, String, ForeignKey, JSON, DateTime, func
from sqlalchemy.orm import relationship
from app.core.database import Base


class InterviewSession(Base):
    __tablename__ = "interview_sessions"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=False)
    role_target = Column(String(100), nullable=False)
    transcript = Column(JSON, default=[])  # [{"question": "...", "answer": "...", "scores": {...}}]
    scores = Column(JSON, default={})  # {"relevance": 80, "completeness": 70, "grammar": 85, "overall": 78}
    status = Column(String(20), default="in_progress")  # in_progress, completed
    current_question_index = Column(Integer, default=0)
    created_at = Column(DateTime, server_default=func.now())

    student = relationship("Student", backref="interview_sessions")
