from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload
from typing import List, Optional
from datetime import datetime, timezone
from app.core.database import get_db
from app.core.security import get_current_user, require_role
from app.models.user import User
from app.models.student import Student
from app.models.company import Company
from app.models.drive import Drive
from app.models.registration import Registration
from app.models.notification import Notification
from app.schemas.drive import (
    DriveCreate, DriveUpdate, DriveOut, RegistrationOut,
    RegistrationStatusUpdate, BulkStatusUpdate,
)

router = APIRouter(prefix="/drives", tags=["Drives"])


@router.get("/", response_model=List[DriveOut])
def list_drives(
    status: Optional[str] = None,
    db: Session = Depends(get_db),
):
    query = db.query(Drive).options(joinedload(Drive.company))
    if status:
        query = query.filter(Drive.status == status)
    drives = query.order_by(Drive.created_at.desc()).all()
    
    result = []
    for drive in drives:
        d = DriveOut.model_validate(drive)
        d.registration_count = db.query(Registration).filter(Registration.drive_id == drive.id).count()
        result.append(d)
    return result


@router.get("/eligible")
def list_eligible_drives(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List drives the current student is eligible for."""
    student = db.query(Student).filter(Student.user_id == current_user.id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student profile not found")

    drives = db.query(Drive).options(joinedload(Drive.company)).filter(
        Drive.status.in_(["upcoming", "active"]),
    ).order_by(Drive.deadline.asc()).all()

    result = []
    for drive in drives:
        # Check eligibility
        criteria = drive.eligibility_criteria or {}
        eligible = True
        
        min_cgpa = criteria.get("min_cgpa", 0)
        if student.cgpa and min_cgpa and student.cgpa < min_cgpa:
            eligible = False
        
        branches = criteria.get("branches", [])
        if branches and student.branch and student.branch not in branches:
            eligible = False

        # Check if already registered
        existing_reg = db.query(Registration).filter(
            Registration.student_id == student.id,
            Registration.drive_id == drive.id,
        ).first()

        d = DriveOut.model_validate(drive)
        d.registration_count = db.query(Registration).filter(Registration.drive_id == drive.id).count()
        
        result.append({
            **d.model_dump(),
            "eligible": eligible,
            "already_registered": existing_reg is not None,
            "registration_status": existing_reg.status if existing_reg else None,
        })
    
    return result


@router.get("/{drive_id}", response_model=DriveOut)
def get_drive(drive_id: int, db: Session = Depends(get_db)):
    drive = db.query(Drive).options(joinedload(Drive.company)).filter(Drive.id == drive_id).first()
    if not drive:
        raise HTTPException(status_code=404, detail="Drive not found")
    d = DriveOut.model_validate(drive)
    d.registration_count = db.query(Registration).filter(Registration.drive_id == drive.id).count()
    return d


@router.post("/", response_model=DriveOut)
def create_drive(
    data: DriveCreate,
    current_user: User = Depends(require_role("tpo")),
    db: Session = Depends(get_db),
):
    # Verify company exists
    company = db.query(Company).filter(Company.id == data.company_id).first()
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")

    drive = Drive(**data.model_dump())
    db.add(drive)
    db.commit()
    db.refresh(drive)
    
    # Reload with company
    drive = db.query(Drive).options(joinedload(Drive.company)).filter(Drive.id == drive.id).first()
    return DriveOut.model_validate(drive)


@router.put("/{drive_id}", response_model=DriveOut)
def update_drive(
    drive_id: int,
    data: DriveUpdate,
    current_user: User = Depends(require_role("tpo")),
    db: Session = Depends(get_db),
):
    drive = db.query(Drive).filter(Drive.id == drive_id).first()
    if not drive:
        raise HTTPException(status_code=404, detail="Drive not found")
    
    update_data = data.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        if value is not None:
            setattr(drive, key, value)
    
    db.commit()
    db.refresh(drive)
    drive = db.query(Drive).options(joinedload(Drive.company)).filter(Drive.id == drive.id).first()
    return DriveOut.model_validate(drive)


@router.delete("/{drive_id}")
def delete_drive(
    drive_id: int,
    current_user: User = Depends(require_role("tpo")),
    db: Session = Depends(get_db),
):
    drive = db.query(Drive).filter(Drive.id == drive_id).first()
    if not drive:
        raise HTTPException(status_code=404, detail="Drive not found")
    db.delete(drive)
    db.commit()
    return {"message": "Drive deleted successfully"}


# === Registration endpoints ===

@router.post("/{drive_id}/register")
def register_for_drive(
    drive_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    student = db.query(Student).filter(Student.user_id == current_user.id).first()
    if not student:
        raise HTTPException(status_code=400, detail="Complete your student profile first")

    drive = db.query(Drive).filter(Drive.id == drive_id).first()
    if not drive:
        raise HTTPException(status_code=404, detail="Drive not found")
    
    if drive.status not in ("upcoming", "active"):
        raise HTTPException(status_code=400, detail="Drive is not accepting registrations")

    # Check deadline
    if drive.deadline and drive.deadline < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Registration deadline has passed")

    # Check if already registered
    existing = db.query(Registration).filter(
        Registration.student_id == student.id,
        Registration.drive_id == drive_id,
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="Already registered for this drive")

    # Check eligibility
    criteria = drive.eligibility_criteria or {}
    min_cgpa = criteria.get("min_cgpa", 0)
    if student.cgpa and min_cgpa and student.cgpa < min_cgpa:
        raise HTTPException(status_code=400, detail=f"Minimum CGPA required: {min_cgpa}")
    
    branches = criteria.get("branches", [])
    if branches and student.branch and student.branch not in branches:
        raise HTTPException(status_code=400, detail=f"Your branch is not eligible for this drive")

    registration = Registration(student_id=student.id, drive_id=drive_id)
    db.add(registration)
    db.commit()
    db.refresh(registration)
    return {"message": "Successfully registered", "registration_id": registration.id}


@router.get("/{drive_id}/registrations", response_model=List[RegistrationOut])
def get_drive_registrations(
    drive_id: int,
    status: Optional[str] = None,
    current_user: User = Depends(require_role("tpo")),
    db: Session = Depends(get_db),
):
    query = db.query(Registration).filter(Registration.drive_id == drive_id)
    if status:
        query = query.filter(Registration.status == status)
    
    registrations = query.all()
    result = []
    for reg in registrations:
        student = db.query(Student).filter(Student.id == reg.student_id).first()
        user = db.query(User).filter(User.id == student.user_id).first() if student else None
        r = RegistrationOut(
            id=reg.id,
            student_id=reg.student_id,
            drive_id=reg.drive_id,
            status=reg.status,
            current_round=reg.current_round,
            applied_at=reg.applied_at,
            student_name=user.name if user else None,
            student_roll_no=student.roll_no if student else None,
            student_branch=student.branch if student else None,
            student_cgpa=student.cgpa if student else None,
        )
        result.append(r)
    return result


@router.put("/registrations/{registration_id}/status")
def update_registration_status(
    registration_id: int,
    data: RegistrationStatusUpdate,
    current_user: User = Depends(require_role("tpo")),
    db: Session = Depends(get_db),
):
    reg = db.query(Registration).filter(Registration.id == registration_id).first()
    if not reg:
        raise HTTPException(status_code=404, detail="Registration not found")
    
    reg.status = data.status
    if data.current_round:
        reg.current_round = data.current_round

    # Create notification for student
    student = db.query(Student).filter(Student.id == reg.student_id).first()
    if student:
        drive = db.query(Drive).filter(Drive.id == reg.drive_id).first()
        notification = Notification(
            user_id=student.user_id,
            title="Application Status Updated",
            message=f"Your application for '{drive.title}' has been updated to: {data.status}",
            type="success" if data.status == "selected" else ("warning" if data.status == "shortlisted" else "info"),
            link=f"/student/applications",
        )
        db.add(notification)

    db.commit()
    return {"message": "Status updated successfully"}


@router.put("/registrations/bulk-status")
def bulk_update_status(
    data: BulkStatusUpdate,
    current_user: User = Depends(require_role("tpo")),
    db: Session = Depends(get_db),
):
    for reg_id in data.registration_ids:
        reg = db.query(Registration).filter(Registration.id == reg_id).first()
        if reg:
            reg.status = data.status
            if data.current_round:
                reg.current_round = data.current_round
            
            # Notification
            student = db.query(Student).filter(Student.id == reg.student_id).first()
            if student:
                drive = db.query(Drive).filter(Drive.id == reg.drive_id).first()
                notification = Notification(
                    user_id=student.user_id,
                    title="Application Status Updated",
                    message=f"Your application for '{drive.title}' has been updated to: {data.status}",
                    type="success" if data.status == "selected" else "info",
                )
                db.add(notification)
    
    db.commit()
    return {"message": f"Updated {len(data.registration_ids)} registrations"}
