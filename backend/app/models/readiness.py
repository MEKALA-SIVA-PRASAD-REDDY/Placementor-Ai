from sqlalchemy import Column, Integer, Float, ForeignKey, DateTime, func
from sqlalchemy.orm import relationship
from app.core.database import Base


class ReadinessScore(Base):
    __tablename__ = "readiness_scores"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"), unique=True, nullable=False)
    resume_pct = Column(Float, default=0.0)
    interview_pct = Column(Float, default=0.0)
    gd_pct = Column(Float, default=0.0)
    aptitude_pct = Column(Float, default=0.0)
    overall = Column(Float, default=0.0)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())

    student = relationship("Student", backref="readiness_score")
