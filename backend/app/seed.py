import asyncio
from sqlalchemy.orm import Session
from app.core.database import SessionLocal, create_tables
from app.core.security import hash_password
from app.models.user import User
from app.models.student import Student
from app.models.company import Company
from app.models.drive import Drive
from app.models.registration import Registration
from app.models.readiness import ReadinessScore
from datetime import datetime, timedelta, timezone


def seed_data():
    create_tables()
    db = SessionLocal()
    
    # Check if already seeded
    if db.query(User).count() > 0:
        print("Database already seeded.")
        db.close()
        return

    print("Seeding database...")

    # 1. Create TPO User
    tpo_user = User(
        name="Admin TPO",
        email="tpo@placementor.ai",
        password_hash=hash_password("password123"),
        role="tpo"
    )
    db.add(tpo_user)

    # 2. Create Student Users
    student_users = []
    students = []
    
    student_data = [
        {"name": "Rahul Sharma", "email": "rahul@example.com", "roll": "CS2001", "branch": "Computer Science", "cgpa": 8.5},
        {"name": "Priya Patel", "email": "priya@example.com", "roll": "CS2002", "branch": "Computer Science", "cgpa": 9.1},
        {"name": "Amit Kumar", "email": "amit@example.com", "roll": "IT2001", "branch": "Information Technology", "cgpa": 7.8},
        {"name": "Neha Singh", "email": "neha@example.com", "roll": "EC2001", "branch": "Electronics", "cgpa": 8.2},
        {"name": "Vikram Reddy", "email": "vikram@example.com", "roll": "ME2001", "branch": "Mechanical", "cgpa": 7.5},
    ]
    
    for i, data in enumerate(student_data):
        user = User(
            name=data["name"],
            email=data["email"],
            password_hash=hash_password("password123"),
            role="student"
        )
        db.add(user)
        db.flush()
        
        student = Student(
            user_id=user.id,
            roll_no=data["roll"],
            branch=data["branch"],
            cgpa=data["cgpa"],
            phone=f"987654321{i}"
        )
        db.add(student)
        db.flush()
        
        # Add a readiness score for each
        readiness = ReadinessScore(
            student_id=student.id,
            resume_pct=75.0 + i*2,
            interview_pct=80.0 - i,
            gd_pct=70.0 + i*3,
            aptitude_pct=85.0 - i*2,
        )
        readiness.overall = (readiness.resume_pct * 0.3) + (readiness.interview_pct * 0.3) + (readiness.gd_pct * 0.2) + (readiness.aptitude_pct * 0.2)
        db.add(readiness)
        
        student_users.append(user)
        students.append(student)

    # 3. Create Companies
    companies = [
        Company(
            name="TechCorp Solutions",
            description="Leading provider of enterprise software solutions.",
            package_lpa=12.5,
            visit_date=datetime.now(timezone.utc).date() + timedelta(days=15),
            website="https://techcorp.example.com"
        ),
        Company(
            name="DataSystems Inc",
            description="Pioneers in big data analytics and machine learning.",
            package_lpa=15.0,
            visit_date=datetime.now(timezone.utc).date() + timedelta(days=20),
            website="https://datasystems.example.com"
        ),
        Company(
            name="Global Finance Bank",
            description="International banking and financial services.",
            package_lpa=18.0,
            visit_date=datetime.now(timezone.utc).date() + timedelta(days=5),
            website="https://gfb.example.com"
        ),
        Company(
            name="Innovatech",
            description="Fast-growing startup in the AI space.",
            package_lpa=8.0,
            visit_date=datetime.now(timezone.utc).date() - timedelta(days=5),
            website="https://innovatech.example.com"
        )
    ]
    for c in companies:
        db.add(c)
    db.flush()

    # 4. Create Drives
    drives = [
        Drive(
            company_id=companies[0].id,
            title="Software Engineer - Campus Recruitment",
            description="Looking for passionate developers for our core product team.",
            job_description="Full stack development using React and Python. Understanding of databases required.",
            rounds=["Aptitude", "Technical Interview", "HR Interview"],
            eligibility_criteria={"min_cgpa": 7.0, "branches": ["Computer Science", "Information Technology"]},
            deadline=datetime.now(timezone.utc) + timedelta(days=10),
            status="active"
        ),
        Drive(
            company_id=companies[1].id,
            title="Data Analyst Role",
            description="Join our data science team.",
            rounds=["Aptitude", "Coding Task", "Technical Interview", "HR Interview"],
            eligibility_criteria={"min_cgpa": 8.0},
            deadline=datetime.now(timezone.utc) + timedelta(days=15),
            status="upcoming"
        ),
        Drive(
            company_id=companies[2].id,
            title="Technology Analyst",
            description="Technology role in investment banking.",
            rounds=["Aptitude", "GD", "Technical Interview", "HR Interview"],
            eligibility_criteria={"min_cgpa": 8.5, "branches": ["Computer Science", "Information Technology", "Electronics"]},
            deadline=datetime.now(timezone.utc) + timedelta(days=2),
            status="active"
        ),
        Drive(
            company_id=companies[3].id,
            title="Frontend Developer",
            description="React JS developer role.",
            rounds=["Technical Task", "Technical Interview"],
            eligibility_criteria={"min_cgpa": 6.5},
            deadline=datetime.now(timezone.utc) - timedelta(days=1),
            status="completed"
        )
    ]
    for d in drives:
        db.add(d)
    db.flush()

    # 5. Create Registrations
    registrations = [
        Registration(student_id=students[0].id, drive_id=drives[0].id, status="shortlisted", current_round="Technical Interview"),
        Registration(student_id=students[0].id, drive_id=drives[2].id, status="applied"),
        Registration(student_id=students[1].id, drive_id=drives[0].id, status="applied"),
        Registration(student_id=students[1].id, drive_id=drives[1].id, status="applied"),
        Registration(student_id=students[1].id, drive_id=drives[2].id, status="shortlisted", current_round="GD"),
        Registration(student_id=students[2].id, drive_id=drives[0].id, status="rejected"),
        Registration(student_id=students[3].id, drive_id=drives[2].id, status="applied"),
        Registration(student_id=students[0].id, drive_id=drives[3].id, status="selected"),
        Registration(student_id=students[2].id, drive_id=drives[3].id, status="selected"),
    ]
    for r in registrations:
        db.add(r)
    
    db.commit()
    print("Seeding complete! You can log in with:")
    print("TPO: tpo@placementor.ai / password123")
    print("Student: rahul@example.com / password123")
    db.close()


if __name__ == "__main__":
    seed_data()
