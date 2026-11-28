import json
import random
import uuid
import urllib.error
import urllib.request
from pathlib import Path
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from app.aptitude_learning import (
    SUBJECTS,
    get_catalog,
    get_enriched_questions,
    get_lesson,
)
from app.core.config import settings
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.user import User
from app.models.student import Student
from app.models.aptitude import (
    AptitudeAttempt,
    AptitudeLearningAttempt,
    AptitudeQuestionBookmark,
    AptitudeStudyLog,
)
from app.schemas.ml import AptitudeSubmitRequest, AptitudeResultOut

router = APIRouter(prefix="/aptitude", tags=["Aptitude Practice"])

TUTOR_SYSTEM_PROMPT = (
    "You are an expert IT Aptitude Tutor. Explain the requested topic clearly for a tech job candidate. "
    "Structure your answer in Markdown with three distinct sections: "
    "1. Core Concept & Logic, 2. Key Formulas or Patterns, and "
    "3. One Practical Step-by-Step IT Interview Example with a detailed solution. "
    "Keep the explanation accurate, focused, and understandable."
)


class ExplainTopicRequest(BaseModel):
    topic: str = Field(min_length=1, max_length=120)


class LearningAttemptRequest(BaseModel):
    submission_token: str = Field(default_factory=lambda: str(uuid.uuid4()), min_length=36, max_length=36)
    subject_id: str = Field(min_length=1, max_length=50)
    topic_id: str | None = Field(default=None, max_length=100)
    mode: Literal["practice", "test"]
    question_ids: list[str] = Field(min_length=1, max_length=50)
    answers: dict[str, str] = Field(max_length=50)
    time_taken_seconds: int = Field(ge=0, le=14400)


class BookmarkRequest(BaseModel):
    question_id: str = Field(min_length=1, max_length=80)


class StudyTimeRequest(BaseModel):
    submission_token: str = Field(min_length=36, max_length=36)
    topic_id: str = Field(min_length=1, max_length=100)
    duration_seconds: int = Field(ge=1, le=300)


@router.post("/explain-topic")
def explain_topic(data: ExplainTopicRequest):
    topic = data.topic.strip()
    if not topic:
        raise HTTPException(status_code=422, detail="Topic cannot be empty")

    payload = json.dumps({
        "model": settings.OLLAMA_MODEL,
        "messages": [
            {"role": "system", "content": TUTOR_SYSTEM_PROMPT},
            {"role": "user", "content": f"Explain this aptitude topic: {topic}"},
        ],
        "stream": False,
        "options": {"temperature": 0.2},
    }).encode("utf-8")
    request = urllib.request.Request(
        f"{settings.OLLAMA_URL.rstrip('/')}/api/chat",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )

    try:
        with urllib.request.urlopen(request, timeout=120) as response:
            result = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        raise HTTPException(
            status_code=502,
            detail="Ollama rejected the request. Check that the configured model is installed.",
        ) from exc
    except (urllib.error.URLError, TimeoutError) as exc:
        raise HTTPException(
            status_code=503,
            detail="Local Ollama is unavailable. Start Ollama and ensure the configured model is installed.",
        ) from exc
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=502, detail="Ollama returned an invalid response") from exc

    message = result.get("message") if isinstance(result, dict) else None
    content = message.get("content") if isinstance(message, dict) else None
    explanation = content.strip() if isinstance(content, str) else ""
    if not explanation:
        raise HTTPException(status_code=502, detail="Ollama returned an empty explanation")
    return {"topic": topic, "explanation": explanation}

QUESTIONS_FILE = Path(__file__).resolve().parents[3] / "data" / "aptitude_questions.json"


def load_questions():
    with QUESTIONS_FILE.open("r", encoding="utf-8") as question_file:
        return json.load(question_file)


def _student_for_user(current_user: User, db: Session) -> Student:
    student = db.query(Student).filter(Student.user_id == current_user.id).first()
    if not student:
        raise HTTPException(
            status_code=400, detail="Complete your student profile first"
        )
    return student


def _learning_bank() -> list[dict]:
    return get_enriched_questions(load_questions())


def _safe_question(question: dict, include_answers: bool = False) -> dict:
    result = {
        key: question[key]
        for key in (
            "id", "subject_id", "topic_id", "subtopic", "question", "options",
            "difficulty", "question_type", "estimated_seconds", "exam_tags", "provenance",
        )
        if key in question
    }
    if include_answers:
        result["correct_answer"] = question["correct_answer"]
        result["explanation"] = question.get("explanation", "")
        result["solution_steps"] = question.get("solution_steps", [])
    return result


def _attempt_result(attempt: AptitudeLearningAttempt, bank: list[dict]) -> dict:
    bank_by_id = {question["id"]: question for question in bank}
    submitted_answers = attempt.answers or {}
    review = []
    for question_id in attempt.question_ids or []:
        question = bank_by_id.get(question_id)
        if not question:
            continue
        selected = submitted_answers.get(question_id)
        correct_answer = question["correct_answer"]
        review.append({
            **_safe_question(question, include_answers=True),
            "selected_answer": selected,
            "is_correct": selected is not None
            and str(selected).strip().casefold() == str(correct_answer).strip().casefold(),
        })
    return {
        "id": attempt.id,
        "subject_id": attempt.subject_id,
        "topic_id": attempt.topic_id,
        "mode": attempt.mode,
        "score": attempt.score,
        "total": attempt.total,
        "accuracy": round(attempt.score / max(attempt.total, 1) * 100, 1),
        "time_taken_seconds": attempt.time_taken_seconds,
        "created_at": attempt.created_at,
        "review": review,
    }


def _learning_progress(student_id: int, db: Session) -> dict:
    catalog = get_catalog(load_questions())
    attempts = (
        db.query(AptitudeLearningAttempt)
        .filter(AptitudeLearningAttempt.student_id == student_id)
        .order_by(AptitudeLearningAttempt.created_at.desc())
        .all()
    )
    study_logs = (
        db.query(AptitudeStudyLog)
        .filter(AptitudeStudyLog.student_id == student_id)
        .all()
    )
    questions_attempted = sum(attempt.total for attempt in attempts)
    correct_answers = sum(attempt.score for attempt in attempts)
    accuracy = round(correct_answers / questions_attempted * 100, 1) if questions_attempted else 0

    topic_stats: dict[str, dict] = {}
    daily: dict[str, dict[str, int]] = {}
    for attempt in attempts:
        if attempt.topic_id:
            stats = topic_stats.setdefault(
                attempt.topic_id, {"attempts": 0, "questions": 0, "correct": 0, "seconds": 0}
            )
            stats["attempts"] += 1
            stats["questions"] += attempt.total
            stats["correct"] += attempt.score
            stats["seconds"] += attempt.time_taken_seconds
        day = attempt.created_at.date().isoformat() if attempt.created_at else "unknown"
        activity = daily.setdefault(day, {"questions_attempted": 0, "study_seconds": 0})
        activity["questions_attempted"] += attempt.total
    for study_log in study_logs:
        stats = topic_stats.setdefault(
            study_log.topic_id,
            {"attempts": 0, "questions": 0, "correct": 0, "seconds": 0},
        )
        stats["seconds"] += study_log.duration_seconds
        day = study_log.created_at.date().isoformat() if study_log.created_at else "unknown"
        activity = daily.setdefault(day, {"questions_attempted": 0, "study_seconds": 0})
        activity["study_seconds"] += study_log.duration_seconds

    topic_map = {
        topic["id"]: {**topic, "subject_name": subject["name"]}
        for subject in catalog
        for topic in subject["topics"]
    }
    topic_progress = []
    for topic_id, topic in topic_map.items():
        stats = topic_stats.get(topic_id, {"attempts": 0, "questions": 0, "correct": 0, "seconds": 0})
        topic_accuracy = round(stats["correct"] / stats["questions"] * 100, 1) if stats["questions"] else 0
        completed = stats["questions"] >= 5 and topic_accuracy >= 70
        topic_progress.append({
            "topic_id": topic_id,
            "topic_name": topic["name"],
            "subject_id": topic["subject_id"],
            "subject_name": topic["subject_name"],
            "attempts": stats["attempts"],
            "questions_attempted": stats["questions"],
            "accuracy": topic_accuracy,
            "completion_percentage": min(80, stats["questions"] * 16)
            + (20 if completed else 0),
            "time_spent_seconds": stats["seconds"],
            "status": "completed" if completed else "in_progress" if stats["questions"] else "not_started",
        })

    subject_progress = []
    for subject in catalog:
        subject_topics = [
            item for item in topic_progress if item["subject_id"] == subject["id"]
        ]
        subject_questions = sum(item["questions_attempted"] for item in subject_topics)
        subject_correct = sum(
            topic_stats.get(item["topic_id"], {}).get("correct", 0)
            for item in subject_topics
        )
        subject_progress.append({
            "subject_id": subject["id"],
            "subject_name": subject["name"],
            "questions_attempted": subject_questions,
            "accuracy": round(subject_correct / subject_questions * 100, 1)
            if subject_questions else 0,
            "completed_topics": sum(item["status"] == "completed" for item in subject_topics),
            "topics_in_progress": sum(item["status"] == "in_progress" for item in subject_topics),
        })

    weak_topics = [
        topic for topic in topic_progress
        if topic["questions_attempted"] >= 5 and topic["accuracy"] < 50
    ]
    weakest_topics = sorted(
        [topic for topic in topic_progress if topic["questions_attempted"] >= 5],
        key=lambda topic: topic["accuracy"],
    )[:5]
    recommendations = []
    for topic in weakest_topics:
        if topic["accuracy"] < 50:
            advice = "Review concepts and try easier questions."
        elif topic["accuracy"] < 75:
            advice = "Review worked examples and target medium questions."
        else:
            advice = "Try harder questions and a timed test."
        recommendations.append({**topic, "recommendation": advice})
    if not recommendations:
        next_topic = next(
            (
                topic for topic in topic_progress
                if topic["questions_attempted"] < 5
                and topic_map[topic["topic_id"]]["question_count"] > 0
            ),
            None,
        )
        recommendations.append({
            **(next_topic or {"topic_id": None}),
            "recommendation": (
                "Start this topic to build a performance history."
                if next_topic and next_topic["questions_attempted"] == 0
                else "Keep practicing this topic; complete five questions to unlock evidence-based recommendations."
                if next_topic
                else "Add questions to the bank to get a new personalized recommendation."
            ),
        })

    recent = [
        {
            "id": attempt.id,
            "topic_id": attempt.topic_id,
            "subject_id": attempt.subject_id,
            "mode": attempt.mode,
            "score": attempt.score,
            "total": attempt.total,
            "accuracy": round(attempt.score / max(attempt.total, 1) * 100, 1),
            "time_taken_seconds": attempt.time_taken_seconds,
            "created_at": attempt.created_at,
        }
        for attempt in attempts[:10]
    ]
    questions_total = sum(topic["question_count"] for subject in catalog for topic in subject["topics"])
    return {
        "subjects": catalog,
        "total_topics": sum(len(subject["topics"]) for subject in catalog),
        "total_questions": questions_total,
        "completed_topics": sum(topic["status"] == "completed" for topic in topic_progress),
        "topics_in_progress": sum(topic["status"] == "in_progress" for topic in topic_progress),
        "questions_attempted": questions_attempted,
        "correct_answers": correct_answers,
        "incorrect_answers": questions_attempted - correct_answers,
        "total_attempts": len(attempts),
        "accuracy": accuracy,
        "average_seconds_per_question": round(
            sum(attempt.time_taken_seconds for attempt in attempts) / questions_attempted, 1
        ) if questions_attempted else 0,
        "study_time_seconds": sum(log.duration_seconds for log in study_logs),
        "subject_progress": subject_progress,
        "weak_topics": weak_topics,
        "recommendations": recommendations,
        "topic_progress": topic_progress,
        "daily_activity": [
            {"date": day, **activity}
            for day, activity in sorted(daily.items())[-30:]
        ],
        "recent_attempts": recent,
    }


@router.get("/learning/catalog")
def get_learning_catalog(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    student = _student_for_user(current_user, db)
    progress = _learning_progress(student.id, db)
    return {
        "subjects": progress["subjects"],
        "total_topics": progress["total_topics"],
        "total_questions": progress["total_questions"],
        "completed_topics": progress["completed_topics"],
        "topics_in_progress": progress["topics_in_progress"],
        "accuracy": progress["accuracy"],
        "study_time_seconds": progress["study_time_seconds"],
        "subject_progress": progress["subject_progress"],
        "topic_progress": progress["topic_progress"],
        "recommendations": progress["recommendations"],
        "recent_attempts": progress["recent_attempts"],
        "daily_activity": progress["daily_activity"],
    }


@router.get("/learning/topics/{topic_id}")
def get_learning_topic(
    topic_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    student = _student_for_user(current_user, db)
    catalog = get_catalog(load_questions())
    topic = next(
        (topic for subject in catalog for topic in subject["topics"] if topic["id"] == topic_id),
        None,
    )
    if not topic:
        raise HTTPException(status_code=404, detail="Aptitude topic not found")
    bank = [question for question in _learning_bank() if question["topic_id"] == topic_id]
    stats = next(
        (item for item in _learning_progress(student.id, db)["topic_progress"] if item["topic_id"] == topic_id),
        None,
    )
    return {
        "topic": topic,
        "lesson": get_lesson(topic_id, topic["name"], bank),
        "progress": stats,
        "question_count": len(bank),
    }


@router.get("/learning/questions")
def get_learning_questions(
    subject_id: str | None = None,
    topic_id: str | None = None,
    difficulty: Literal["easy", "medium", "hard"] | None = None,
    exam: str | None = None,
    mode: Literal["practice", "test"] = "test",
    count: int = Query(default=20, ge=1, le=50),
    question_ids: list[str] | None = Query(default=None, max_length=50),
    current_user: User = Depends(get_current_user),
):
    if subject_id and subject_id not in {subject["id"] for subject in SUBJECTS}:
        raise HTTPException(status_code=422, detail="Unknown aptitude subject")
    if topic_id and topic_id not in {
        topic["id"] for subject in get_catalog(load_questions()) for topic in subject["topics"]
    }:
        raise HTTPException(status_code=404, detail="Aptitude topic not found")
    if exam and exam not in {
        "general-placement", "tcs-nqt", "infosys", "wipro", "accenture", "other-service-based"
    }:
        raise HTTPException(status_code=422, detail="Unknown company or exam filter")
    questions = _learning_bank()
    if subject_id:
        questions = [question for question in questions if question["subject_id"] == subject_id]
    if topic_id:
        questions = [question for question in questions if question["topic_id"] == topic_id]
    if difficulty:
        questions = [question for question in questions if question.get("difficulty") == difficulty]
    if exam:
        questions = [question for question in questions if exam in question["exam_tags"]]
    if question_ids:
        requested = set(question_ids)
        questions = [question for question in questions if question["id"] in requested]
        if len(questions) != len(requested):
            raise HTTPException(status_code=404, detail="One or more aptitude questions were not found")
    selected = random.sample(questions, min(count, len(questions)))
    return [_safe_question(question, include_answers=mode == "practice") for question in selected]


@router.post("/learning/attempts")
def submit_learning_attempt(
    data: LearningAttemptRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    student = _student_for_user(current_user, db)
    if data.subject_id not in {subject["id"] for subject in SUBJECTS}:
        raise HTTPException(status_code=422, detail="Unknown aptitude subject")
    previous = (
        db.query(AptitudeLearningAttempt)
        .filter_by(student_id=student.id, submission_token=data.submission_token)
        .first()
    )
    if previous:
        return _attempt_result(previous, _learning_bank())

    if len(set(data.question_ids)) != len(data.question_ids):
        raise HTTPException(status_code=422, detail="Question IDs must be unique")
    bank = _learning_bank()
    question_lookup = {question["id"]: question for question in bank}
    selected_questions = []
    for question_id in data.question_ids:
        question = question_lookup.get(question_id)
        if not question or question["subject_id"] != data.subject_id:
            raise HTTPException(status_code=422, detail="Question does not belong to this subject")
        if data.topic_id and question["topic_id"] != data.topic_id:
            raise HTTPException(status_code=422, detail="Question does not belong to this topic")
        selected_questions.append(question)
    valid_ids = set(data.question_ids)
    if set(data.answers) - valid_ids:
        raise HTTPException(status_code=422, detail="Answers contain an unselected question")

    correct = sum(
        1 for question in selected_questions
        if str(data.answers.get(question["id"], "")).strip().casefold()
        == str(question["correct_answer"]).strip().casefold()
    )
    attempt = AptitudeLearningAttempt(
        student_id=student.id,
        submission_token=data.submission_token,
        subject_id=data.subject_id,
        topic_id=data.topic_id,
        mode=data.mode,
        score=correct,
        total=len(selected_questions),
        time_taken_seconds=data.time_taken_seconds,
        question_ids=data.question_ids,
        answers=data.answers,
    )
    db.add(attempt)
    db.commit()
    db.refresh(attempt)
    return _attempt_result(attempt, bank)


@router.get("/learning/progress")
def get_learning_progress(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    student = _student_for_user(current_user, db)
    return _learning_progress(student.id, db)


@router.post("/learning/study-time", status_code=201)
def record_learning_time(
    data: StudyTimeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    student = _student_for_user(current_user, db)
    valid_topic = any(
        topic["id"] == data.topic_id
        for subject in get_catalog(load_questions())
        for topic in subject["topics"]
    )
    if not valid_topic:
        raise HTTPException(status_code=404, detail="Aptitude topic not found")
    existing = (
        db.query(AptitudeStudyLog)
        .filter_by(student_id=student.id, submission_token=data.submission_token)
        .first()
    )
    if not existing:
        db.add(
            AptitudeStudyLog(
                student_id=student.id,
                topic_id=data.topic_id,
                submission_token=data.submission_token,
                duration_seconds=data.duration_seconds,
            )
        )
        db.commit()
    return {"topic_id": data.topic_id, "recorded": not bool(existing)}


@router.get("/learning/attempts")
def get_learning_attempts(
    limit: int = Query(default=20, ge=1, le=50),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    student = _student_for_user(current_user, db)
    attempts = (
        db.query(AptitudeLearningAttempt)
        .filter(AptitudeLearningAttempt.student_id == student.id)
        .order_by(AptitudeLearningAttempt.created_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    bank = _learning_bank()
    return [_attempt_result(attempt, bank) for attempt in attempts]


@router.get("/learning/bookmarks")
def get_learning_bookmarks(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    student = _student_for_user(current_user, db)
    bookmarks = (
        db.query(AptitudeQuestionBookmark)
        .filter(AptitudeQuestionBookmark.student_id == student.id)
        .order_by(AptitudeQuestionBookmark.created_at.desc())
        .all()
    )
    questions = {question["id"]: question for question in _learning_bank()}
    return [
        _safe_question(questions[bookmark.question_id], include_answers=True)
        for bookmark in bookmarks
        if bookmark.question_id in questions
    ]


@router.post("/learning/bookmarks", status_code=201)
def add_learning_bookmark(
    data: BookmarkRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    student = _student_for_user(current_user, db)
    question = next(
        (question for question in _learning_bank() if question["id"] == data.question_id),
        None,
    )
    if not question:
        raise HTTPException(status_code=404, detail="Aptitude question not found")
    bookmark = (
        db.query(AptitudeQuestionBookmark)
        .filter_by(student_id=student.id, question_id=data.question_id)
        .first()
    )
    if not bookmark:
        db.add(AptitudeQuestionBookmark(student_id=student.id, question_id=data.question_id))
        db.commit()
    return {"question_id": data.question_id, "bookmarked": True}


@router.delete("/learning/bookmarks/{question_id}")
def remove_learning_bookmark(
    question_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    student = _student_for_user(current_user, db)
    bookmark = (
        db.query(AptitudeQuestionBookmark)
        .filter_by(student_id=student.id, question_id=question_id)
        .first()
    )
    if bookmark:
        db.delete(bookmark)
        db.commit()
    return {"question_id": question_id, "bookmarked": False}


@router.get("/categories")
def get_categories():
    questions = load_questions()
    return [{"category": cat, "count": len(qs)} for cat, qs in questions.items()]


@router.get("/questions")
def get_questions(
    category: str = "quantitative",
    count: int = 10,
    difficulty: str = None,
):
    questions = load_questions()
    category_qs = questions.get(category, [])
    
    if difficulty:
        category_qs = [q for q in category_qs if q.get("difficulty") == difficulty]
    
    # Randomize and limit
    selected = random.sample(category_qs, min(count, len(category_qs)))
    
    # Return without correct answers
    return [{
        "id": q["id"],
        "question": q["question"],
        "options": q["options"],
        "category": category,
        "difficulty": q.get("difficulty", "medium"),
    } for q in selected]


@router.post("/submit")
def submit_aptitude(
    data: AptitudeSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    student = db.query(Student).filter(Student.user_id == current_user.id).first()
    if not student:
        raise HTTPException(status_code=400, detail="Complete your student profile first")

    questions = load_questions()
    category_qs = questions.get(data.category, [])
    
    # Build lookup
    q_lookup = {str(q["id"]): q for q in category_qs}
    
    correct = 0
    total = len(data.answers)
    correct_answers = {}
    explanations = {}
    
    for q_id, answer in data.answers.items():
        q = q_lookup.get(str(q_id))
        if q:
            correct_answers[q_id] = q["correct_answer"]
            explanations[q_id] = q.get("explanation", "")
            if answer == q["correct_answer"]:
                correct += 1

    percentage = round(correct / max(total, 1) * 100, 1)

    # Store attempt
    attempt = AptitudeAttempt(
        student_id=student.id,
        category=data.category,
        score=correct,
        total=total,
        time_taken_seconds=data.time_taken_seconds,
        answers=json.dumps(data.answers),
    )
    db.add(attempt)
    db.commit()
    
    # Update readiness
    _update_readiness(student.id, db)
    
    return {
        "score": correct,
        "total": total,
        "percentage": percentage,
        "correct_answers": correct_answers,
        "explanations": explanations,
    }


@router.get("/my-attempts")
def get_my_attempts(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    student = db.query(Student).filter(Student.user_id == current_user.id).first()
    if not student:
        return []
    
    attempts = db.query(AptitudeAttempt).filter(
        AptitudeAttempt.student_id == student.id
    ).order_by(AptitudeAttempt.attempted_at.desc()).limit(20).all()
    
    return [{
        "id": a.id,
        "category": a.category,
        "score": a.score,
        "total": a.total,
        "percentage": round(a.score / max(a.total, 1) * 100, 1),
        "time_taken_seconds": a.time_taken_seconds,
        "attempted_at": a.attempted_at,
    } for a in attempts]


def _update_readiness(student_id: int, db: Session):
    from app.models.readiness import ReadinessScore
    
    # Average last 3 aptitude attempts
    attempts = db.query(AptitudeAttempt).filter(
        AptitudeAttempt.student_id == student_id
    ).order_by(AptitudeAttempt.attempted_at.desc()).limit(3).all()
    
    if not attempts:
        return
    
    avg_pct = sum(a.score / max(a.total, 1) * 100 for a in attempts) / len(attempts)
    
    readiness = db.query(ReadinessScore).filter(ReadinessScore.student_id == student_id).first()
    if not readiness:
        readiness = ReadinessScore(student_id=student_id)
        db.add(readiness)
    
    readiness.aptitude_pct = round(avg_pct, 1)
    readiness.overall = round(
        0.3 * readiness.resume_pct + 0.3 * readiness.interview_pct + 
        0.2 * readiness.gd_pct + 0.2 * readiness.aptitude_pct, 1
    )
    db.commit()
