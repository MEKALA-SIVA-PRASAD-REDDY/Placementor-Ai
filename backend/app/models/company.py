from sqlalchemy import Column, Integer, String, Float, JSON, Date, DateTime, func
from app.core.database import Base


class Company(Base):
    __tablename__ = "companies"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(200), nullable=False)
    description = Column(String(2000), nullable=True)
    package_lpa = Column(Float, nullable=True)
    eligibility_criteria = Column(JSON, default={})
    visit_date = Column(Date, nullable=True)
    logo_url = Column(String(500), nullable=True)
    website = Column(String(500), nullable=True)
    created_at = Column(DateTime, server_default=func.now())
