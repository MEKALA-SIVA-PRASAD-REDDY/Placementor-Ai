from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
from app.core.database import get_db
from app.core.security import get_current_user, require_role
from app.models.user import User
from app.models.student import Student
from app.models.readiness import ReadinessScore
from app.schemas.auth import StudentOut, StudentUpdate, StudentProfileOut, UserOut

router = APIRouter(prefix="/students", tags=["Students"])


@router.get("/me", response_model=StudentProfileOut)
def get_my_profile(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    student = db.query(Student).filter(Student.user_id == current_user.id).first()
    return StudentProfileOut(
        user=UserOut.model_validate(current_user),
        student=StudentOut.model_validate(student) if student else None,
    )


@router.put("/me", response_model=StudentOut)
def update_my_profile(data: StudentUpdate, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    student = db.query(Student).filter(Student.user_id == current_user.id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student profile not found")

    update_data = data.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(student, key, value)
    
    db.commit()
    db.refresh(student)
    return StudentOut.model_validate(student)


@router.get("/", response_model=List[StudentOut])
def list_students(
    branch: str = None,
    min_cgpa: float = None,
    current_user: User = Depends(require_role("tpo")),
    db: Session = Depends(get_db)
):
    query = db.query(Student)
    if branch:
        query = query.filter(Student.branch == branch)
    if min_cgpa:
        query = query.filter(Student.cgpa >= min_cgpa)
    
    students = query.all()
    return [StudentOut.model_validate(s) for s in students]


@router.get("/dashboard-stats")
def student_dashboard_stats(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    from app.models.registration import Registration
    from app.models.drive import Drive
    from app.models.notification import Notification
    from datetime import datetime, timezone

    student = db.query(Student).filter(Student.user_id == current_user.id).first()
    if not student:
        return {"error": "No student profile"}

    # Count applications
    total_applications = db.query(Registration).filter(Registration.student_id == student.id).count()
    shortlisted = db.query(Registration).filter(
        Registration.student_id == student.id, Registration.status == "shortlisted"
    ).count()
    selected = db.query(Registration).filter(
        Registration.student_id == student.id, Registration.status == "selected"
    ).count()

    # Upcoming drives
    upcoming_drives = db.query(Drive).filter(
        Drive.status.in_(["upcoming", "active"]),
        Drive.deadline > datetime.now(timezone.utc)
    ).count()

    # Unread notifications
    unread_notifications = db.query(Notification).filter(
        Notification.user_id == current_user.id,
        Notification.read == False
    ).count()

    # Readiness score
    readiness = db.query(ReadinessScore).filter(ReadinessScore.student_id == student.id).first()
    
    # Profile completeness
    fields = [student.roll_no, student.branch, student.cgpa, student.phone, student.resume_url]
    completeness = sum(1 for f in fields if f) / len(fields) * 100

    return {
        "total_applications": total_applications,
        "shortlisted": shortlisted,
        "selected": selected,
        "upcoming_drives": upcoming_drives,
        "unread_notifications": unread_notifications,
        "readiness": {
            "resume_pct": readiness.resume_pct if readiness else 0,
            "interview_pct": readiness.interview_pct if readiness else 0,
            "gd_pct": readiness.gd_pct if readiness else 0,
            "aptitude_pct": readiness.aptitude_pct if readiness else 0,
            "overall": readiness.overall if readiness else 0,
        },
        "profile_completeness": completeness,
    }
