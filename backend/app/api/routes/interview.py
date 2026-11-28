import json
import os
import random
import urllib.error
import urllib.request
from app.core.config import settings
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.user import User
from app.models.student import Student
from app.models.interview import InterviewSession
from app.schemas.ml import InterviewStartRequest, InterviewAnswerRequest, InterviewReportOut

router = APIRouter(prefix="/interview", tags=["Mock Interview"])


@router.get("/local-status")
def local_model_status():
    """Report whether the configured local Ollama model is available."""
    try:
        with urllib.request.urlopen(
            f"{settings.OLLAMA_URL.rstrip('/')}/api/tags", timeout=2
        ) as response:
            payload = json.loads(response.read().decode("utf-8"))
        models = [model.get("name") for model in payload.get("models", [])]
        return {
            "available": settings.OLLAMA_MODEL in models,
            "model": settings.OLLAMA_MODEL,
            "url": settings.OLLAMA_URL,
        }
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError):
        return {
            "available": False,
            "model": settings.OLLAMA_MODEL,
            "url": settings.OLLAMA_URL,
        }

# Load question bank
# __file__ is backend/app/api/routes/interview.py
QUESTIONS_FILE = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(__file__)))), "data", "interview_questions.json")


def load_questions():
    try:
        with open(QUESTIONS_FILE, 'r') as f:
            return json.load(f)
    except Exception:
        return {}


@router.post("/start")
def start_interview(
    data: InterviewStartRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    student = db.query(Student).filter(Student.user_id == current_user.id).first()
    if not student:
        raise HTTPException(status_code=400, detail="Complete your student profile first")

    questions_bank = load_questions()
    role = data.role_target.lower()
    
    # Find matching role questions
    role_questions = questions_bank.get(role, questions_bank.get("general", []))
    if not role_questions:
        role_questions = questions_bank.get("general", [])
    
    # Select subset
    selected = random.sample(role_questions, min(5, len(role_questions)))
    
    session = InterviewSession(
        student_id=student.id,
        role_target=data.role_target,
        transcript=[],
        scores={},
        status="in_progress",
        current_question_index=0,
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    
    # Store selected questions in transcript metadata
    session.transcript = [{"questions": selected}]
    db.commit()
    
    return {
        "session_id": session.id,
        "role_target": data.role_target,
        "total_questions": len(selected),
        "current_question": {
            "index": 0,
            "question": selected[0]["question"],
            "category": selected[0].get("category", "General"),
        },
    }


@router.post("/{session_id}/answer")
def submit_answer(
    session_id: int,
    data: InterviewAnswerRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    session = db.query(InterviewSession).filter(InterviewSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Interview session not found")
    
    if session.status != "in_progress":
        raise HTTPException(status_code=400, detail="Interview session is already completed")

    transcript = session.transcript or [{}]
    questions = transcript[0].get("questions", [])
    current_idx = session.current_question_index
    
    if current_idx >= len(questions):
        raise HTTPException(status_code=400, detail="All questions answered")

    current_q = questions[current_idx]

    # Analyze answer
    from app.ml.interview_pipeline import analyze_answer
    analysis = analyze_answer(data.answer, current_q)
    
    # Add to transcript
    answer_record = {
        "question_index": current_idx,
        "question": current_q["question"],
        "answer": data.answer,
        "scores": analysis,
    }
    
    if len(transcript) <= 1:
        transcript.append(answer_record)
    else:
        transcript.append(answer_record)
    
    session.transcript = transcript
    session.current_question_index = current_idx + 1
    
    # Check if interview is complete
    is_complete = (current_idx + 1) >= len(questions)
    next_question = None
    
    if is_complete:
        session.status = "completed"
        # Calculate overall scores
        answer_records = [t for t in transcript if "scores" in t]
        if answer_records:
            avg_scores = {
                "relevance": round(sum(a["scores"]["relevance"] for a in answer_records) / len(answer_records), 1),
                "completeness": round(sum(a["scores"]["completeness"] for a in answer_records) / len(answer_records), 1),
                "grammar": round(sum(a["scores"]["grammar"] for a in answer_records) / len(answer_records), 1),
                "filler_score": round(sum(a["scores"]["filler_score"] for a in answer_records) / len(answer_records), 1),
                "overall": round(sum(a["scores"]["overall"] for a in answer_records) / len(answer_records), 1),
            }
            session.scores = avg_scores
            
            # Update readiness
            student = db.query(Student).filter(Student.user_id == current_user.id).first()
            if student:
                _update_readiness(student.id, avg_scores["overall"], db)
    else:
        next_q = questions[current_idx + 1]
        next_question = {
            "index": current_idx + 1,
            "question": next_q["question"],
            "category": next_q.get("category", "General"),
        }
    
    db.commit()
    
    return {
        "answer_analysis": analysis,
        "is_complete": is_complete,
        "next_question": next_question,
        "questions_remaining": len(questions) - current_idx - 1,
    }


@router.get("/{session_id}/report")
def get_interview_report(
    session_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    session = db.query(InterviewSession).filter(InterviewSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Interview session not found")
    
    return {
        "id": session.id,
        "role_target": session.role_target,
        "status": session.status,
        "scores": session.scores,
        "transcript": session.transcript,
        "created_at": session.created_at,
    }


@router.get("/my-sessions")
def get_my_sessions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    student = db.query(Student).filter(Student.user_id == current_user.id).first()
    if not student:
        return []
    
    sessions = db.query(InterviewSession).filter(
        InterviewSession.student_id == student.id
    ).order_by(InterviewSession.created_at.desc()).limit(10).all()
    
    return [{
        "id": s.id,
        "role_target": s.role_target,
        "status": s.status,
        "scores": s.scores,
        "created_at": s.created_at,
    } for s in sessions]


def _update_readiness(student_id: int, interview_score: float, db: Session):
    from app.models.readiness import ReadinessScore
    
    readiness = db.query(ReadinessScore).filter(ReadinessScore.student_id == student_id).first()
    if not readiness:
        readiness = ReadinessScore(student_id=student_id)
        db.add(readiness)
    
    readiness.interview_pct = interview_score
    readiness.overall = round(
        0.3 * readiness.resume_pct + 
        0.3 * readiness.interview_pct + 
        0.2 * readiness.gd_pct + 
        0.2 * readiness.aptitude_pct, 1
    )
    db.commit()
