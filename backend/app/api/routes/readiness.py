from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.user import User
from app.models.student import Student
from app.models.readiness import ReadinessScore
from app.schemas.ml import ReadinessOut

router = APIRouter(prefix="/readiness", tags=["Readiness Score"])


@router.get("/me", response_model=ReadinessOut)
def get_my_readiness(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    student = db.query(Student).filter(Student.user_id == current_user.id).first()
    if not student:
        return ReadinessOut()
    
    readiness = db.query(ReadinessScore).filter(ReadinessScore.student_id == student.id).first()
    if not readiness:
        return ReadinessOut()
    
    return ReadinessOut.model_validate(readiness)


@router.get("/{student_id}", response_model=ReadinessOut)
def get_readiness(
    student_id: int,
    db: Session = Depends(get_db),
):
    readiness = db.query(ReadinessScore).filter(ReadinessScore.student_id == student_id).first()
    if not readiness:
        return ReadinessOut()
    return ReadinessOut.model_validate(readiness)
