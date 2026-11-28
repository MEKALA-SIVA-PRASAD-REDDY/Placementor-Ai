from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.core.database import get_db
from app.core.security import require_role
from app.models.user import User
from app.models.student import Student
from app.models.company import Company
from app.models.drive import Drive
from app.models.registration import Registration

router = APIRouter(prefix="/reports", tags=["Reports"])


@router.get("/dashboard-stats")
def tpo_dashboard_stats(
    current_user: User = Depends(require_role("tpo")),
    db: Session = Depends(get_db),
):
    total_students = db.query(Student).count()
    total_companies = db.query(Company).count()
    total_drives = db.query(Drive).count()
    active_drives = db.query(Drive).filter(Drive.status.in_(["upcoming", "active"])).count()
    
    total_registrations = db.query(Registration).count()
    selected_count = db.query(Registration).filter(Registration.status == "selected").count()
    
    placement_rate = (selected_count / total_students * 100) if total_students > 0 else 0

    # Average package
    avg_package = db.query(func.avg(Company.package_lpa)).scalar() or 0

    return {
        "total_students": total_students,
        "total_companies": total_companies,
        "total_drives": total_drives,
        "active_drives": active_drives,
        "total_registrations": total_registrations,
        "selected_count": selected_count,
        "placement_rate": round(placement_rate, 1),
        "avg_package": round(float(avg_package), 2),
    }


@router.get("/placement-by-branch")
def placement_by_branch(
    current_user: User = Depends(require_role("tpo")),
    db: Session = Depends(get_db),
):
    branches = db.query(Student.branch).distinct().all()
    result = []
    for (branch,) in branches:
        if not branch:
            continue
        total = db.query(Student).filter(Student.branch == branch).count()
        placed = db.query(Registration).join(Student).filter(
            Student.branch == branch,
            Registration.status == "selected",
        ).count()
        result.append({
            "branch": branch,
            "total_students": total,
            "placed": placed,
            "percentage": round(placed / total * 100, 1) if total > 0 else 0,
        })
    return result


@router.get("/package-distribution")
def package_distribution(
    current_user: User = Depends(require_role("tpo")),
    db: Session = Depends(get_db),
):
    companies = db.query(Company).filter(Company.package_lpa.isnot(None)).all()
    ranges = {"0-5": 0, "5-10": 0, "10-15": 0, "15-20": 0, "20+": 0}
    for c in companies:
        pkg = c.package_lpa
        if pkg <= 5:
            ranges["0-5"] += 1
        elif pkg <= 10:
            ranges["5-10"] += 1
        elif pkg <= 15:
            ranges["10-15"] += 1
        elif pkg <= 20:
            ranges["15-20"] += 1
        else:
            ranges["20+"] += 1
    return [{"range": k, "count": v} for k, v in ranges.items()]


@router.get("/drive-funnel/{drive_id}")
def drive_funnel(
    drive_id: int,
    current_user: User = Depends(require_role("tpo")),
    db: Session = Depends(get_db),
):
    statuses = ["applied", "shortlisted", "selected", "rejected"]
    result = []
    for status in statuses:
        count = db.query(Registration).filter(
            Registration.drive_id == drive_id,
            Registration.status == status,
        ).count()
        result.append({"status": status, "count": count})
    return result
