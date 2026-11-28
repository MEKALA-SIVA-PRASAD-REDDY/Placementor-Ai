from sqlalchemy import Column, Integer, String, Float, ForeignKey, JSON, DateTime, func
from sqlalchemy.orm import relationship
from app.core.database import Base


class Student(Base):
    __tablename__ = "students"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, nullable=False)
    roll_no = Column(String(50), unique=True, nullable=True)
    branch = Column(String(100), nullable=True)
    cgpa = Column(Float, nullable=True)
    resume_url = Column(String(500), nullable=True)
    phone = Column(String(20), nullable=True)
    eligibility_flags = Column(JSON, default={})
    created_at = Column(DateTime, server_default=func.now())

    user = relationship("User", backref="student_profile")
