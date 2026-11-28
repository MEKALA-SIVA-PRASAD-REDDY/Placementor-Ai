from sqlalchemy import Column, Integer, String, ForeignKey, JSON, Date, DateTime, func
from sqlalchemy.orm import relationship
from app.core.database import Base


class Drive(Base):
    __tablename__ = "drives"

    id = Column(Integer, primary_key=True, index=True)
    company_id = Column(Integer, ForeignKey("companies.id"), nullable=False)
    title = Column(String(300), nullable=False)
    description = Column(String(5000), nullable=True)
    job_description = Column(String(10000), nullable=True)
    rounds = Column(JSON, default=[])  # e.g. ["Aptitude", "GD", "Technical", "HR"]
    eligibility_criteria = Column(JSON, default={})  # e.g. {"min_cgpa": 7.0, "branches": ["CSE","IT"]}
    deadline = Column(DateTime, nullable=True)
    status = Column(String(20), default="upcoming")  # upcoming, active, completed, cancelled
    created_at = Column(DateTime, server_default=func.now())

    company = relationship("Company", backref="drives")
