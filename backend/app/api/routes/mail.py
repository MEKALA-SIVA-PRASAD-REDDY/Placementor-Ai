import html
import json
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.core.database import get_db
from app.core.security import require_role
from app.models.drive import Drive
from app.models.student import Student
from app.models.user import User
from app.schemas.mail import MailSendRequest

router = APIRouter(prefix="/mail", tags=["TPO Mail"])
RESEND_BATCH_SIZE = 100
RESEND_API_URL = "https://api.resend.com/emails/batch"


@router.get("/students")
def list_email_students(
    _current_user: User = Depends(require_role("tpo")),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(User, Student)
        .outerjoin(Student, Student.user_id == User.id)
        .filter(User.role == "student")
        .order_by(User.name, User.id)
        .all()
    )
    return [
        {
            "id": user.id,
            "name": user.name,
            "email": user.email,
            "branch": student.branch if student else None,
            "cgpa": student.cgpa if student else None,
            "phone": student.phone if student else None,
        }
        for user, student in rows
    ]


def _send_resend_batch(emails: list[dict], api_key: str) -> int:
    request = Request(
        RESEND_API_URL,
        data=json.dumps(emails).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with urlopen(request, timeout=20) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except HTTPError as error:
        raise HTTPException(
            status_code=502,
            detail=f"Resend rejected the email batch (HTTP {error.code}).",
        ) from error
    except URLError as error:
        raise HTTPException(
            status_code=502,
            detail=f"Could not connect to Resend: {error.reason}",
        ) from error
    except (TimeoutError, json.JSONDecodeError) as error:
        raise HTTPException(
            status_code=502,
            detail="Resend did not return a valid response.",
        ) from error

    results = payload.get("data") if isinstance(payload, dict) else None
    if not isinstance(results, list):
        raise HTTPException(status_code=502, detail="Resend returned an unexpected response.")
    return sum(1 for result in results if isinstance(result, dict) and not result.get("error"))


@router.get("/drives")
def list_announcement_drives(
    _current_user: User = Depends(require_role("tpo")),
    db: Session = Depends(get_db),
):
    drives = (
        db.query(Drive)
        .options(joinedload(Drive.company))
        .filter(Drive.status.in_(["upcoming", "active"]))
        .order_by(Drive.created_at.desc())
        .all()
    )
    return [
        {
            "id": drive.id,
            "title": drive.title,
            "company": drive.company.name,
            "package_lpa": drive.company.package_lpa,
            "deadline": drive.deadline.isoformat() if drive.deadline else None,
            "status": drive.status,
        }
        for drive in drives
    ]


@router.post("/send")
def send_student_email(
    data: MailSendRequest,
    _current_user: User = Depends(require_role("tpo")),
    db: Session = Depends(get_db),
):
    api_key = settings.RESEND_API_KEY.strip()
    from_email = settings.RESEND_FROM_EMAIL.strip()
    if not api_key:
        raise HTTPException(status_code=503, detail="Resend is not configured: set RESEND_API_KEY.")
    if not from_email:
        raise HTTPException(
            status_code=503,
            detail="Resend is not configured: set RESEND_FROM_EMAIL to an address on a verified domain.",
        )

    subject = data.subject
    message = data.message
    drive = None
    if data.mode == "drive_announcement":
        drive = (
            db.query(Drive)
            .options(joinedload(Drive.company))
            .filter(
                Drive.id == data.drive_id,
                Drive.status.in_(["upcoming", "active"]),
            )
            .first()
        )
        if not drive:
            raise HTTPException(status_code=404, detail="Active or upcoming drive not found.")
        subject = f"Placement opportunity: {drive.title}"
        deadline = drive.deadline.strftime("%B %d, %Y") if drive.deadline else "To be announced"
        package = (
            f"{drive.company.package_lpa:g} LPA"
            if drive.company.package_lpa is not None
            else "Not specified"
        )
        message = (
            f"A placement opportunity is available with {drive.company.name}.\n\n"
            f"Drive: {drive.title}\n"
            f"Package: {package}\n"
            f"Application deadline: {deadline}\n\n"
            "Sign in to PlaceMentor AI to review the eligibility criteria and apply."
        )

    student_query = db.query(User).filter(User.role == "student")
    if data.student_ids is not None:
        student_query = student_query.filter(User.id.in_(data.student_ids))
    students = student_query.order_by(User.id).all()
    if not students:
        if data.student_ids is not None:
            raise HTTPException(status_code=404, detail="No matching student accounts were found.")
        raise HTTPException(status_code=400, detail="There are no student accounts to email.")
    if data.student_ids is not None and len(students) != len(data.student_ids):
        raise HTTPException(status_code=404, detail="One or more selected students were not found.")

    safe_subject = subject or ""
    safe_message = message or ""
    emails = [
        {
            "from": from_email,
            "to": [student.email],
            "subject": safe_subject,
            "text": f"Hello {student.name},\n\n{safe_message}\n\nTraining and Placement Office",
            "html": (
                f"<p>Hello {html.escape(student.name)},</p>"
                f"<p>{html.escape(safe_message).replace(chr(10), '<br>')}</p>"
                "<p>Training and Placement Office</p>"
            ),
        }
        for student in students
    ]

    sent = 0
    for offset in range(0, len(emails), RESEND_BATCH_SIZE):
        batch = emails[offset : offset + RESEND_BATCH_SIZE]
        try:
            batch_sent = _send_resend_batch(batch, api_key)
        except HTTPException as error:
            raise HTTPException(
                status_code=502,
                detail=f"Resend sent {sent} of {len(emails)} emails before a batch failed. {error.detail}",
            ) from error
        sent += batch_sent
        if batch_sent != len(batch):
            raise HTTPException(
                status_code=502,
                detail=f"Resend accepted {sent} of {len(emails)} emails. Check delivery status before retrying.",
            )

    return {"sent": sent, "recipients": len(emails), "mode": data.mode}
