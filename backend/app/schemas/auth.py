from pydantic import BaseModel, EmailStr
from typing import Optional
from datetime import datetime


class UserSignup(BaseModel):
    name: str
    email: EmailStr
    password: str
    role: str = "student"  # "student" or "tpo"
    # Student-specific fields (optional at signup)
    roll_no: Optional[str] = None
    branch: Optional[str] = None
    cgpa: Optional[float] = None
    phone: Optional[str] = None


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: "UserOut"


class UserOut(BaseModel):
    id: int
    name: str
    email: str
    role: str
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class StudentOut(BaseModel):
    id: int
    user_id: int
    roll_no: Optional[str] = None
    branch: Optional[str] = None
    cgpa: Optional[float] = None
    resume_url: Optional[str] = None
    phone: Optional[str] = None
    eligibility_flags: Optional[dict] = {}

    class Config:
        from_attributes = True


class StudentUpdate(BaseModel):
    roll_no: Optional[str] = None
    branch: Optional[str] = None
    cgpa: Optional[float] = None
    phone: Optional[str] = None


class StudentProfileOut(BaseModel):
    user: UserOut
    student: Optional[StudentOut] = None

    class Config:
        from_attributes = True
