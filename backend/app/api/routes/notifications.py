from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
from app.core.database import get_db
from app.core.security import get_current_user, require_role
from app.models.user import User
from app.models.student import Student
from app.models.announcement import Announcement
from app.models.notification import Notification
from app.schemas.ml import AnnouncementCreate, AnnouncementOut, NotificationOut

router = APIRouter(tags=["Notifications"])


# === Announcements (TPO) ===

@router.post("/announcements", response_model=AnnouncementOut)
def create_announcement(
    data: AnnouncementCreate,
    current_user: User = Depends(require_role("tpo")),
    db: Session = Depends(get_db),
):
    announcement = Announcement(
        title=data.title,
        message=data.message,
        drive_id=data.drive_id,
        target_group=data.target_group,
        created_by=current_user.id,
    )
    db.add(announcement)
    db.flush()

    # Fan out to notifications
    students_query = db.query(Student)
    if data.target_group and data.target_group != "all":
        students_query = students_query.filter(Student.branch == data.target_group)
    
    students = students_query.all()
    for student in students:
        notification = Notification(
            user_id=student.user_id,
            title=data.title,
            message=data.message,
            type="info",
        )
        db.add(notification)

    db.commit()
    db.refresh(announcement)
    return AnnouncementOut.model_validate(announcement)


@router.get("/announcements", response_model=List[AnnouncementOut])
def list_announcements(db: Session = Depends(get_db)):
    announcements = db.query(Announcement).order_by(Announcement.created_at.desc()).limit(50).all()
    return [AnnouncementOut.model_validate(a) for a in announcements]


# === Notifications (Student) ===

@router.get("/notifications", response_model=List[NotificationOut])
def get_notifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    notifications = db.query(Notification).filter(
        Notification.user_id == current_user.id
    ).order_by(Notification.created_at.desc()).limit(50).all()
    return [NotificationOut.model_validate(n) for n in notifications]


@router.put("/notifications/{notification_id}/read")
def mark_notification_read(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    notification = db.query(Notification).filter(
        Notification.id == notification_id,
        Notification.user_id == current_user.id,
    ).first()
    if not notification:
        raise HTTPException(status_code=404, detail="Notification not found")
    
    notification.read = True
    db.commit()
    return {"message": "Marked as read"}


@router.put("/notifications/read-all")
def mark_all_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(Notification).filter(
        Notification.user_id == current_user.id,
        Notification.read == False,
    ).update({"read": True})
    db.commit()
    return {"message": "All notifications marked as read"}
