import json
import os
import random
import re
import urllib.error
import urllib.request
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import get_current_user
from app.core.config import settings
from app.models.user import User
from app.models.student import Student
from app.models.gd import GDSession
from app.schemas.ml import GDStartRequest, GDTurnRequest, CompanyAnalyzeRequest

router = APIRouter(prefix="/gd", tags=["GD Simulator"])

TOPICS_FILE = os.path.join(
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(__file__)))),
    "data",
    "gd_topics.json",
)


def load_topics():
    try:
        with open(TOPICS_FILE, 'r') as f:
            return json.load(f)
    except Exception:
        return []


@router.get("/topics")
def list_topics():
    topics = load_topics()
    return [{"id": i, "topic": t["topic"], "description": t.get("description", "")} for i, t in enumerate(topics)]


@router.post("/analyze-company")
def analyze_company(
    data: CompanyAnalyzeRequest,
    current_user: User = Depends(get_current_user),
):
    company_name = data.company_name.strip()
    if not company_name:
        raise HTTPException(status_code=400, detail="Company name is required")

    prompt = (
        "You are a group discussion preparation assistant. For the company below, return only "
        "valid JSON with exactly these fields: topic (a concise GD topic string) and points "
        "(an array of exactly 3 concise technical or collaboration points). Do not use markdown. "
        f"Company: {company_name}"
    )
    result = _ask_local_model(prompt)
    if not result:
        result = {
            "topic": f"How should teams prepare for technical collaboration at {company_name}?",
            "points": [
                "Design clear ownership and communication across engineering teams.",
                "Balance delivery speed with security, testing, and reliability.",
                "Use measurable feedback to improve collaboration and product outcomes.",
            ],
        }

    return {"company_name": company_name, **result, "local_model": _local_model_available(), "model": settings.OLLAMA_MODEL}


def _local_model_available():
    try:
        with urllib.request.urlopen(f"{settings.OLLAMA_URL.rstrip('/')}/api/tags", timeout=2) as response:
            models = json.loads(response.read().decode("utf-8")).get("models", [])
        return settings.OLLAMA_MODEL in [model.get("name") for model in models]
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError):
        return False


def _ask_local_model(prompt: str):
    payload = json.dumps({"model": settings.OLLAMA_MODEL, "prompt": prompt, "stream": False, "format": "json"}).encode("utf-8")
    try:
        request = urllib.request.Request(
            f"{settings.OLLAMA_URL.rstrip('/')}/api/generate",
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(request, timeout=15) as response:
            raw = json.loads(response.read().decode("utf-8")).get("response", "")
        raw = re.sub(r"^```(?:json)?|```$", "", raw.strip(), flags=re.IGNORECASE).strip()
        parsed = json.loads(raw)
        topic = str(parsed.get("topic", "")).strip()
        points = [str(point).strip() for point in parsed.get("points", []) if str(point).strip()]
        if topic and len(points) >= 3:
            return {"topic": topic, "points": points[:3]}
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError, AttributeError, TypeError):
        pass
    return None


@router.post("/start")
def start_gd(
    data: GDStartRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    student = db.query(Student).filter(Student.user_id == current_user.id).first()
    if not student:
        raise HTTPException(status_code=400, detail="Complete your student profile first")

    topics = load_topics()
    if not topics:
        raise HTTPException(status_code=500, detail="No GD topics available")

    # Select topic
    # Select a generated company topic or an existing topic.
    if data.points and data.topic:
        topic_data = {
            "topic": data.topic,
            "description": data.description or "Explore technical collaboration and engineering practices.",
            "keywords": data.points,
            "participants": {
                "AI Engineering Lead": {"talking_points": data.points},
                "AI Product Partner": {"talking_points": data.points[::-1]},
            },
        }
    elif data.topic:
        topic_data = next((t for t in topics if t["topic"].lower() == data.topic.lower()), None)
        if not topic_data:
            topic_data = random.choice(topics)
    else:
        topic_data = random.choice(topics)

    # Create session
    session = GDSession(
        student_id=student.id,
        topic=topic_data["topic"],
        transcript=[],
        status="in_progress",
        current_turn=0,
        max_turns=8,
    )
    db.add(session)
    db.commit()
    db.refresh(session)

    # AI participant opens the discussion
    from app.ml.gd_pipeline import get_ai_response
    participants = list(topic_data.get("participants", {}).keys())
    opener = participants[0] if participants else "AI Participant 1"
    opening_points = topic_data.get("participants", {}).get(opener, {}).get("talking_points", [])
    opening_text = opening_points[0] if opening_points else f"Let me start this discussion on '{topic_data['topic']}'. I believe this is an important topic that affects many aspects of our society."

    transcript = [{
        "speaker": opener,
        "text": opening_text,
        "turn": 0,
    }]
    session.transcript = transcript
    session.current_turn = 1
    db.commit()

    return {
        "session_id": session.id,
        "topic": topic_data["topic"],
        "description": topic_data.get("description", ""),
        "participants": participants,
        "max_turns": session.max_turns,
        "transcript": transcript,
        "your_turn": True,
    }


@router.post("/{session_id}/turn")
def submit_turn(
    session_id: int,
    data: GDTurnRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    session = db.query(GDSession).filter(GDSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="GD session not found")
    
    if session.status != "in_progress":
        raise HTTPException(status_code=400, detail="GD session is already completed")

    topics = load_topics()
    topic_data = next((t for t in topics if t["topic"] == session.topic), {})

    transcript = session.transcript or []

    # Add student's turn
    transcript.append({
        "speaker": "student",
        "text": data.text,
        "turn": session.current_turn,
    })

    # Check if GD is complete
    if session.current_turn + 1 >= session.max_turns:
        session.status = "completed"
        session.transcript = transcript
        session.current_turn = session.current_turn + 1
        
        # Score the session
        from app.ml.gd_pipeline import analyze_gd_session
        scores = analyze_gd_session(transcript, topic_data)
        session.scores = scores
        
        # Update readiness
        student = db.query(Student).filter(Student.user_id == current_user.id).first()
        if student:
            _update_readiness(student.id, scores["overall"], db)
        
        db.commit()
        return {
            "transcript": transcript,
            "is_complete": True,
            "scores": scores,
        }

    # AI responds
    from app.ml.gd_pipeline import get_ai_response
    participants = list(topic_data.get("participants", {}).keys())
    # Alternate between AI participants
    ai_idx = (session.current_turn // 2) % max(len(participants), 1)
    ai_name = participants[ai_idx] if participants else "AI Participant"
    
    ai_response = get_ai_response(topic_data, ai_name, session.current_turn, data.text, transcript)
    transcript.append({
        "speaker": ai_name,
        "text": ai_response,
        "turn": session.current_turn + 1,
    })

    session.transcript = transcript
    session.current_turn = session.current_turn + 2
    db.commit()

    return {
        "transcript": transcript,
        "is_complete": False,
        "turns_remaining": session.max_turns - session.current_turn,
        "your_turn": True,
    }


@router.get("/{session_id}/report")
def get_gd_report(
    session_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    session = db.query(GDSession).filter(GDSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="GD session not found")
    
    return {
        "id": session.id,
        "topic": session.topic,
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
    
    sessions = db.query(GDSession).filter(
        GDSession.student_id == student.id
    ).order_by(GDSession.created_at.desc()).limit(10).all()
    
    return [{
        "id": s.id, "topic": s.topic, "status": s.status,
        "scores": s.scores, "created_at": s.created_at,
    } for s in sessions]


def _update_readiness(student_id: int, gd_score: float, db: Session):
    from app.models.readiness import ReadinessScore
    readiness = db.query(ReadinessScore).filter(ReadinessScore.student_id == student_id).first()
    if not readiness:
        readiness = ReadinessScore(student_id=student_id)
        db.add(readiness)
    readiness.gd_pct = gd_score
    readiness.overall = round(
        0.3 * readiness.resume_pct + 0.3 * readiness.interview_pct + 
        0.2 * readiness.gd_pct + 0.2 * readiness.aptitude_pct, 1
    )
    db.commit()
