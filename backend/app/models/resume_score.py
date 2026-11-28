from sqlalchemy import Column, Integer, Float, ForeignKey, JSON, DateTime, String, func
from sqlalchemy.orm import relationship
from app.core.database import Base


class ResumeScore(Base):
    __tablename__ = "resume_scores"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=False)
    ats_score = Column(Float, nullable=False)
    breakdown = Column(JSON, default={})  # {"semantic_match": 85, "keyword_coverage": 70, "formatting": 90}
    suggestions = Column(JSON, default=[])  # ["Add more action verbs", "Include skills section"]
    resume_text = Column(String(50000), nullable=True)
    job_description = Column(String(10000), nullable=True)
    scored_at = Column(DateTime, server_default=func.now())

    student = relationship("Student", backref="resume_scores")
