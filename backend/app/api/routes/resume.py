import os
import uuid
import json
import re
import urllib.error
import urllib.request
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy.orm import Session
from typing import Optional, List
from app.core.database import get_db
from app.core.security import get_current_user
from app.core.config import settings
from app.models.user import User
from app.models.student import Student
from app.models.resume_score import ResumeScore
from app.schemas.ml import ResumeScoreOut, ResumeAuditRequest

router = APIRouter(prefix="/resume", tags=["Resume Analyzer"])


@router.post("/analyze", response_model=ResumeScoreOut)
async def analyze_resume(
    file: UploadFile = File(...),
    job_description: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Validate file type
    allowed_extensions = [".pdf", ".docx", ".doc", ".txt"]
    file_ext = os.path.splitext(file.filename)[1].lower()
    if file_ext not in allowed_extensions:
        raise HTTPException(status_code=400, detail=f"File type not supported. Allowed: {', '.join(allowed_extensions)}")

    # Save file
    os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
    file_id = str(uuid.uuid4())
    file_path = os.path.join(settings.UPLOAD_DIR, f"{file_id}{file_ext}")
    
    content = await file.read()
    if len(content) > settings.MAX_FILE_SIZE:
        raise HTTPException(status_code=400, detail="File too large. Max 10MB.")
    
    with open(file_path, "wb") as f:
        f.write(content)

    # Get student
    student = db.query(Student).filter(Student.user_id == current_user.id).first()
    if not student:
        raise HTTPException(status_code=400, detail="Complete your student profile first")

    # Run analysis pipeline
    from app.ml.resume_pipeline import analyze_resume as run_analysis
    result = run_analysis(file_path, job_description)

    # Store result (including enriched ML pipeline outputs)
    breakdown_data = dict(result.get("breakdown", {}))
    breakdown_data["_skills"] = result.get("skills", [])
    breakdown_data["_missing_keywords"] = result.get("missing_keywords", [])
    breakdown_data["_verdict"] = result.get("verdict", "Low Match")
    breakdown_data["_word_count"] = result.get("word_count")
    breakdown_data["_contact_info"] = result.get("contact_info", {})
    breakdown_data["_sections"] = result.get("sections", {})

    score = ResumeScore(
        student_id=student.id,
        ats_score=result["ats_score"],
        breakdown=breakdown_data,
        suggestions=result.get("suggestions", []),
        resume_text=result.get("resume_text", ""),
        job_description=job_description,
    )
    db.add(score)

    # Update student resume URL
    student.resume_url = file_path

    db.commit()
    db.refresh(score)

    # Update readiness score
    _update_readiness(student.id, db)

    # Return enriched response
    return ResumeScoreOut(
        id=score.id,
        student_id=score.student_id,
        ats_score=score.ats_score,
        breakdown=result.get("breakdown", {}),
        suggestions=score.suggestions,
        skills=result.get("skills", []),
        missing_keywords=result.get("missing_keywords", []),
        verdict=result.get("verdict", "Low Match"),
        word_count=result.get("word_count"),
        contact_info=result.get("contact_info"),
        resume_text=result.get("resume_text", ""),
        scored_at=score.scored_at,
    )


@router.get("/scores/{student_id}", response_model=List[ResumeScoreOut])
def get_resume_scores(
    student_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    scores = db.query(ResumeScore).filter(
        ResumeScore.student_id == student_id
    ).order_by(ResumeScore.scored_at.desc()).limit(10).all()
    
    res = []
    for s in scores:
        b = s.breakdown or {}
        clean_breakdown = {k: v for k, v in b.items() if not k.startswith("_")}
        res.append(ResumeScoreOut(
            id=s.id,
            student_id=s.student_id,
            ats_score=s.ats_score,
            breakdown=clean_breakdown,
            suggestions=s.suggestions or [],
            skills=b.get("_skills", []),
            missing_keywords=b.get("_missing_keywords", []),
            verdict=b.get("_verdict", "Low Match" if s.ats_score < 45 else ("Potential Match" if s.ats_score < 70 else "Strong Match")),
            word_count=b.get("_word_count"),
            contact_info=b.get("_contact_info"),
            resume_text=s.resume_text,
            scored_at=s.scored_at
        ))
    return res


@router.get("/my-scores", response_model=List[ResumeScoreOut])
def get_my_resume_scores(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    student = db.query(Student).filter(Student.user_id == current_user.id).first()
    if not student:
        return []
    scores = db.query(ResumeScore).filter(
        ResumeScore.student_id == student.id
    ).order_by(ResumeScore.scored_at.desc()).limit(10).all()
    
    res = []
    for s in scores:
        b = s.breakdown or {}
        clean_breakdown = {k: v for k, v in b.items() if not k.startswith("_")}
        res.append(ResumeScoreOut(
            id=s.id,
            student_id=s.student_id,
            ats_score=s.ats_score,
            breakdown=clean_breakdown,
            suggestions=s.suggestions or [],
            skills=b.get("_skills", []),
            missing_keywords=b.get("_missing_keywords", []),
            verdict=b.get("_verdict", "Low Match" if s.ats_score < 45 else ("Potential Match" if s.ats_score < 70 else "Strong Match")),
            word_count=b.get("_word_count"),
            contact_info=b.get("_contact_info"),
            resume_text=s.resume_text,
            scored_at=s.scored_at
        ))
    return res


@router.post("/audit-question")
def resume_audit_question(
    data: ResumeAuditRequest,
    current_user: User = Depends(get_current_user),
):
    """Generate one plain-text question strictly from the supplied resume."""
    if not data.resume_text.strip():
        raise HTTPException(status_code=400, detail="Resume text is required")

    answered = len([item for item in data.conversation if item.get("role") == "user"])
    prompt = (
        "You are a voice-based resume auditor. Ask exactly one short question in plain text. "
        "Do not use markdown, bullets, asterisks, greetings, or a target job role. "
        "Ask only about a concrete experience, project, responsibility, or skill explicitly "
        "written in the resume. If a skill is listed, ask how the candidate used it to solve "
        "a specific problem. Never invent resume facts.\n\n"
        f"Resume:\n{data.resume_text[:30000]}\n\n"
        f"Conversation so far:\n{json.dumps(data.conversation[-8:])}\n"
        f"This is audit question {answered + 1}."
    )

    question = _ask_ollama(prompt)
    if not question:
        question = _fallback_audit_question(data.resume_text, answered)

    return {
        "question": question,
        "local_model": bool(_ollama_available()),
        "model": settings.OLLAMA_MODEL,
    }


def _ollama_available() -> bool:
    try:
        with urllib.request.urlopen(f"{settings.OLLAMA_URL.rstrip('/')}/api/tags", timeout=2) as response:
            payload = json.loads(response.read().decode("utf-8"))
        return settings.OLLAMA_MODEL in [model.get("name") for model in payload.get("models", [])]
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError):
        return False


def _ask_ollama(prompt: str):
    payload = json.dumps({
        "model": settings.OLLAMA_MODEL,
        "prompt": prompt,
        "stream": False,
        "options": {"temperature": 0.1},
    }).encode("utf-8")
    try:
        request = urllib.request.Request(
            f"{settings.OLLAMA_URL.rstrip('/')}/api/generate",
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(request, timeout=12) as response:
            text = json.loads(response.read().decode("utf-8")).get("response", "")
        clean = re.sub(r"[*_#\n]+", " ", text).strip()
        return clean[:500] if clean else None
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError):
        return None


def _fallback_audit_question(resume_text: str, answered: int) -> str:
    skills = re.findall(
        r"\b(Python|JavaScript|React|SQL|FastAPI|Django|Docker|AWS|Git|Machine Learning|NLP)\b",
        resume_text,
        re.IGNORECASE,
    )
    if answered == 0:
        return "What did you personally do in the most recent experience or project listed on your resume?"
    if skills:
        skill = skills[min(answered - 1, len(skills) - 1)]
        return f"Tell me about a specific problem you solved using {skill} on your resume."
    return "What was the most challenging responsibility described on your resume, and how did you handle it?"


def _update_readiness(student_id: int, db: Session):
    """Update the readiness score after a new resume analysis."""
    from app.models.readiness import ReadinessScore
    
    latest_resume = db.query(ResumeScore).filter(
        ResumeScore.student_id == student_id
    ).order_by(ResumeScore.scored_at.desc()).first()
    
    readiness = db.query(ReadinessScore).filter(ReadinessScore.student_id == student_id).first()
    if not readiness:
        readiness = ReadinessScore(student_id=student_id)
        db.add(readiness)
    
    if latest_resume:
        readiness.resume_pct = latest_resume.ats_score
    
    # Recalculate overall
    readiness.overall = round(
        0.3 * readiness.resume_pct + 
        0.3 * readiness.interview_pct + 
        0.2 * readiness.gd_pct + 
        0.2 * readiness.aptitude_pct, 1
    )
    db.commit()
