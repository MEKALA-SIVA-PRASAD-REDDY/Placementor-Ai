from pydantic import BaseModel
from typing import Optional, List
from datetime import date, datetime


class CompanyCreate(BaseModel):
    name: str
    description: Optional[str] = None
    package_lpa: Optional[float] = None
    eligibility_criteria: Optional[dict] = {}
    visit_date: Optional[date] = None
    logo_url: Optional[str] = None
    website: Optional[str] = None


class CompanyUpdate(CompanyCreate):
    name: Optional[str] = None


class CompanyOut(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    package_lpa: Optional[float] = None
    eligibility_criteria: Optional[dict] = {}
    visit_date: Optional[date] = None
    logo_url: Optional[str] = None
    website: Optional[str] = None
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class DriveCreate(BaseModel):
    company_id: int
    title: str
    description: Optional[str] = None
    job_description: Optional[str] = None
    rounds: Optional[List[str]] = []
    eligibility_criteria: Optional[dict] = {}
    deadline: Optional[datetime] = None
    status: Optional[str] = "upcoming"


class DriveUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    job_description: Optional[str] = None
    rounds: Optional[List[str]] = None
    eligibility_criteria: Optional[dict] = None
    deadline: Optional[datetime] = None
    status: Optional[str] = None


class DriveOut(BaseModel):
    id: int
    company_id: int
    title: str
    description: Optional[str] = None
    job_description: Optional[str] = None
    rounds: Optional[list] = []
    eligibility_criteria: Optional[dict] = {}
    deadline: Optional[datetime] = None
    status: str
    created_at: Optional[datetime] = None
    company: Optional[CompanyOut] = None
    registration_count: Optional[int] = None

    class Config:
        from_attributes = True


class RegistrationOut(BaseModel):
    id: int
    student_id: int
    drive_id: int
    status: str
    current_round: Optional[str] = None
    applied_at: Optional[datetime] = None
    student_name: Optional[str] = None
    student_roll_no: Optional[str] = None
    student_branch: Optional[str] = None
    student_cgpa: Optional[float] = None

    class Config:
        from_attributes = True


class RegistrationStatusUpdate(BaseModel):
    status: str
    current_round: Optional[str] = None


class BulkStatusUpdate(BaseModel):
    registration_ids: List[int]
    status: str
    current_round: Optional[str] = None
