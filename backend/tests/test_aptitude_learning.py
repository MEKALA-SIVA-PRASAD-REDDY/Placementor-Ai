import unittest

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.routes import aptitude
from app.core.database import Base, get_db
from app.core.security import get_current_user
from app.models import Student, User


class AptitudeLearningApiTests(unittest.TestCase):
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
            cls.student_user = User(
                name="Practice Student",
                email="practice@example.test",
                password_hash="not-used-by-these-tests",
                role="student",
            )
            cls.other_user = User(
                name="Other Student",
                email="other@example.test",
                password_hash="not-used-by-these-tests",
                role="student",
            )
            db.add_all([cls.student_user, cls.other_user])
            db.flush()
            db.add_all([
                Student(user_id=cls.student_user.id),
                Student(user_id=cls.other_user.id),
            ])
            db.commit()
            db.refresh(cls.student_user)
            db.refresh(cls.other_user)

        cls.current_user = cls.student_user
        app = FastAPI()
        app.include_router(aptitude.router, prefix="/api")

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

    def setUp(self):
        with self.session_factory() as db:
            db.query(aptitude.AptitudeLearningAttempt).delete()
            db.query(aptitude.AptitudeQuestionBookmark).delete()
            db.query(aptitude.AptitudeStudyLog).delete()
            db.commit()
        type(self).current_user = self.student_user

    def test_catalog_lists_all_subjects_and_real_question_total(self):
        response = self.client.get("/api/aptitude/learning/catalog")
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(
            {subject["id"] for subject in body["subjects"]},
            {"quantitative", "logical", "verbal", "data-interpretation"},
        )
        self.assertEqual(body["total_topics"], 78)
        self.assertEqual(body["total_questions"], 17)
        self.assertTrue(body["topic_progress"])

    def test_test_questions_hide_answers_and_submission_is_idempotent(self):
        question_response = self.client.get(
            "/api/aptitude/learning/questions",
            params={
                "subject_id": "quantitative",
                "topic_id": "quantitative-time-and-work",
                "mode": "test",
                "count": 5,
            },
        )
        self.assertEqual(question_response.status_code, 200)
        question = question_response.json()[0]
        self.assertNotIn("correct_answer", question)
        self.assertNotIn("explanation", question)

        payload = {
            "submission_token": "6ecef601-2515-47dd-a9d5-dc1723515e6f",
            "subject_id": "quantitative",
            "topic_id": "quantitative-time-and-work",
            "mode": "test",
            "question_ids": [question["id"]],
            "answers": {question["id"]: "6 days"},
            "time_taken_seconds": 30,
        }
        first = self.client.post("/api/aptitude/learning/attempts", json=payload)
        repeated = self.client.post("/api/aptitude/learning/attempts", json=payload)
        self.assertEqual(first.status_code, 200)
        self.assertEqual(first.json()["score"], 1)
        self.assertEqual(repeated.json()["id"], first.json()["id"])
        with self.session_factory() as db:
            self.assertEqual(db.query(aptitude.AptitudeLearningAttempt).count(), 1)

    def test_practice_feedback_and_bookmarks_are_per_student(self):
        question_response = self.client.get(
            "/api/aptitude/learning/questions",
            params={
                "subject_id": "logical",
                "topic_id": "logical-number-series",
                "mode": "practice",
            },
        )
        question = question_response.json()[0]
        self.assertIn("correct_answer", question)
        saved = self.client.post(
            "/api/aptitude/learning/bookmarks",
            json={"question_id": question["id"]},
        )
        self.assertEqual(saved.status_code, 201)
        self.assertEqual(len(self.client.get("/api/aptitude/learning/bookmarks").json()), 1)

        type(self).current_user = self.other_user
        self.assertEqual(self.client.get("/api/aptitude/learning/bookmarks").json(), [])

    def test_invalid_topic_is_rejected(self):
        response = self.client.get(
            "/api/aptitude/learning/questions",
            params={"topic_id": "not-a-topic"},
        )
        self.assertEqual(response.status_code, 404)

    def test_question_from_another_subject_cannot_be_submitted(self):
        payload = {
            "submission_token": "a9b98008-89da-4a2d-bc64-4276e8edb7fa",
            "subject_id": "quantitative",
            "topic_id": "quantitative-time-and-work",
            "mode": "test",
            "question_ids": ["logical-101"],
            "answers": {"logical-101": "127"},
            "time_taken_seconds": 10,
        }
        response = self.client.post("/api/aptitude/learning/attempts", json=payload)
        self.assertEqual(response.status_code, 422)

    def test_study_time_is_persisted_once_per_token(self):
        payload = {
            "submission_token": "114fdc14-1665-4db4-b0f0-ce26c17fbec1",
            "topic_id": "quantitative-percentages",
            "duration_seconds": 30,
        }
        first = self.client.post("/api/aptitude/learning/study-time", json=payload)
        repeated = self.client.post("/api/aptitude/learning/study-time", json=payload)
        self.assertEqual(first.status_code, 201)
        self.assertTrue(first.json()["recorded"])
        self.assertFalse(repeated.json()["recorded"])
        self.assertEqual(
            self.client.get("/api/aptitude/learning/catalog").json()["study_time_seconds"],
            30,
        )


if __name__ == "__main__":
    unittest.main()
