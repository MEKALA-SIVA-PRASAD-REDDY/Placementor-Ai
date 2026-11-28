import unittest
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import app.models
from app.api.routes import mail
from app.core.database import Base, get_db
from app.core.security import get_current_user
from app.models.company import Company
from app.models.drive import Drive
from app.models.user import User


class TpoMailApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(bind=cls.engine)
        cls.session_factory = sessionmaker(bind=cls.engine)
        with cls.session_factory() as db:
            cls.tpo_user = User(
                name="Placement Officer",
                email="tpo@example.test",
                password_hash="not-used-by-these-tests",
                role="tpo",
            )
            cls.students = [
                User(
                    name=f"Student {number}",
                    email=f"student{number}@example.test",
                    password_hash="not-used-by-these-tests",
                    role="student",
                )
                for number in range(2)
            ]
            company = Company(name="Example Company", package_lpa=12.5)
            db.add_all([cls.tpo_user, *cls.students, company])
            db.flush()
            cls.student_ids = [student.id for student in cls.students]
            cls.drive = Drive(
                company_id=company.id,
                title="Graduate Engineer",
                status="active",
            )
            db.add(cls.drive)
            db.commit()
            db.refresh(cls.tpo_user)
            db.refresh(cls.drive)

        cls.current_user = cls.tpo_user
        app = FastAPI()
        app.include_router(mail.router, prefix="/api")

        def override_db():
            with cls.session_factory() as db:
                yield db

        app.dependency_overrides[get_db] = override_db
        app.dependency_overrides[get_current_user] = lambda: cls.current_user
        cls.client = TestClient(app)

    @classmethod
    def tearDownClass(cls):
        cls.client.close()
        Base.metadata.drop_all(bind=cls.engine)
        cls.engine.dispose()

    def test_custom_email_sends_separate_messages_to_all_students(self):
        batches = []

        def record_batch(emails, _api_key):
            batches.append(emails)
            return len(emails)

        with (
            patch.object(mail.settings, "RESEND_API_KEY", "test-key"),
            patch.object(mail.settings, "RESEND_FROM_EMAIL", "TPO <tpo@example.test>"),
            patch.object(mail, "_send_resend_batch", side_effect=record_batch),
        ):
            response = self.client.post(
                "/api/mail/send",
                json={
                    "mode": "custom",
                    "subject": "Placement update",
                    "message": "Please check the portal.",
                },
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["sent"], 2)
        recipients = [email["to"] for email in batches[0]]
        self.assertEqual(
            recipients,
            [["student0@example.test"], ["student1@example.test"]],
        )
        self.assertTrue(all(email["subject"] == "Placement update" for email in batches[0]))

    def test_tpo_student_list_comes_from_database(self):
        response = self.client.get("/api/mail/students")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            {student["email"] for student in response.json()},
            {"student0@example.test", "student1@example.test"},
        )
        self.assertTrue(all("id" in student and "cgpa" in student for student in response.json()))

    def test_custom_email_can_target_only_selected_database_students(self):
        batches = []

        def record_batch(emails, _api_key):
            batches.extend(emails)
            return len(emails)

        with (
            patch.object(mail.settings, "RESEND_API_KEY", "test-key"),
            patch.object(mail.settings, "RESEND_FROM_EMAIL", "TPO <tpo@example.test>"),
            patch.object(mail, "_send_resend_batch", side_effect=record_batch),
        ):
            response = self.client.post(
                "/api/mail/send",
                json={
                    "mode": "custom",
                    "subject": "Placement update",
                    "message": "Please check the portal.",
                    "student_ids": [self.student_ids[1]],
                },
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["recipients"], 1)
        self.assertEqual([email["to"] for email in batches], [["student1@example.test"]])

    def test_drive_announcement_includes_drive_details(self):
        batches = []

        def record_batch(emails, _api_key):
            batches.extend(emails)
            return len(emails)

        with (
            patch.object(mail.settings, "RESEND_API_KEY", "test-key"),
            patch.object(mail.settings, "RESEND_FROM_EMAIL", "TPO <tpo@example.test>"),
            patch.object(mail, "_send_resend_batch", side_effect=record_batch),
        ):
            response = self.client.post(
                "/api/mail/send",
                json={"mode": "drive_announcement", "drive_id": self.drive.id},
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(batches[0]["subject"], "Placement opportunity: Graduate Engineer")
        self.assertIn("Example Company", batches[0]["text"])
        self.assertIn("12.5 LPA", batches[0]["text"])

    def test_sender_configuration_is_required_before_sending(self):
        with (
            patch.object(mail.settings, "RESEND_API_KEY", "test-key"),
            patch.object(mail.settings, "RESEND_FROM_EMAIL", ""),
            patch.object(mail, "_send_resend_batch") as send_batch,
        ):
            response = self.client.post(
                "/api/mail/send",
                json={
                    "mode": "custom",
                    "subject": "Placement update",
                    "message": "Please check the portal.",
                },
            )

        self.assertEqual(response.status_code, 503)
        send_batch.assert_not_called()


if __name__ == "__main__":
    unittest.main()
