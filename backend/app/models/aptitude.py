from sqlalchemy import (
    JSON,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import relationship
from app.core.database import Base


class AptitudeAttempt(Base):
    __tablename__ = "aptitude_attempts"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=False)
    category = Column(String(50), nullable=False)  # "quantitative", "logical", "verbal"
    score = Column(Integer, nullable=False)
    total = Column(Integer, nullable=False)
    time_taken_seconds = Column(Integer, nullable=True)
    answers = Column(String(10000), nullable=True)  # JSON string of answers for review
    attempted_at = Column(DateTime, server_default=func.now())

    student = relationship("Student", backref="aptitude_attempts")


class AptitudeLearningAttempt(Base):
    __tablename__ = "aptitude_learning_attempts"
    __table_args__ = (
        UniqueConstraint("student_id", "submission_token", name="uq_apt_learning_submission"),
    )

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)
    submission_token = Column(String(36), nullable=False)
    subject_id = Column(String(50), nullable=False, index=True)
    topic_id = Column(String(100), nullable=True, index=True)
    mode = Column(String(20), nullable=False)
    score = Column(Integer, nullable=False)
    total = Column(Integer, nullable=False)
    time_taken_seconds = Column(Integer, nullable=False)
    question_ids = Column(JSON, nullable=False)
    answers = Column(JSON, nullable=False)
    created_at = Column(DateTime, server_default=func.now(), nullable=False, index=True)

    student = relationship("Student", backref="aptitude_learning_attempts")


class AptitudeQuestionBookmark(Base):
    __tablename__ = "aptitude_question_bookmarks"
    __table_args__ = (
        UniqueConstraint("student_id", "question_id", name="uq_apt_bookmark_student_question"),
    )

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)
    question_id = Column(String(80), nullable=False)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)

    student = relationship("Student", backref="aptitude_question_bookmarks")


class AptitudeStudyLog(Base):
    __tablename__ = "aptitude_study_logs"
    __table_args__ = (
        UniqueConstraint("student_id", "submission_token", name="uq_apt_study_submission"),
    )

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)
    topic_id = Column(String(100), nullable=False, index=True)
    submission_token = Column(String(36), nullable=False)
    duration_seconds = Column(Integer, nullable=False)
    created_at = Column(DateTime, server_default=func.now(), nullable=False, index=True)

    student = relationship("Student", backref="aptitude_study_logs")
