from sqlalchemy import Column, Integer, String, ForeignKey, JSON, DateTime, func
from sqlalchemy.orm import relationship
from app.core.database import Base


class GDSession(Base):
    __tablename__ = "gd_sessions"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=False)
    topic = Column(String(500), nullable=False)
    transcript = Column(JSON, default=[])  # [{"speaker": "AI_1"|"student", "text": "...", "turn": 1}]
    scores = Column(JSON, default={})
    status = Column(String(20), default="in_progress")
    current_turn = Column(Integer, default=0)
    max_turns = Column(Integer, default=8)
    created_at = Column(DateTime, server_default=func.now())

    student = relationship("Student", backref="gd_sessions")
