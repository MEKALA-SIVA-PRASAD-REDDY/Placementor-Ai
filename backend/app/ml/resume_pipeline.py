"""
Resume Analysis Pipeline — ATS scoring using spaCy + TF-IDF (scikit-learn).

Scoring formula:
    ATS = 0.40 × tfidf_match + 0.30 × keyword_coverage + 0.30 × formatting_score

All component scores are normalized to 0–100.
"""

from __future__ import annotations

import re
import os
import io
from typing import Optional
from functools import lru_cache

# ---------------------------------------------------------------------------
# Lazy-loaded heavy ML libraries
# ---------------------------------------------------------------------------
_nlp = None


def _get_nlp():
    global _nlp
    if _nlp is None:
        try:
            import spacy
            _nlp = spacy.load("en_core_web_sm", disable=["parser"])
            # Inject custom skill EntityRuler
            if "entity_ruler" not in _nlp.pipe_names:
                ruler = _nlp.add_pipe("entity_ruler", before="ner")
                ruler.add_patterns(_SKILL_PATTERNS)
        except Exception:
            _nlp = None
    return _nlp


# ---------------------------------------------------------------------------
# Skill taxonomy for EntityRuler
# ---------------------------------------------------------------------------

_SKILL_PATTERNS = [
    {"label": "SKILL", "pattern": "Python"},
    {"label": "SKILL", "pattern": "Java"},
    {"label": "SKILL", "pattern": "JavaScript"},
    {"label": "SKILL", "pattern": "TypeScript"},
    {"label": "SKILL", "pattern": "C++"},
    {"label": "SKILL", "pattern": "C#"},
    {"label": "SKILL", "pattern": "Go"},
    {"label": "SKILL", "pattern": "Rust"},
    {"label": "SKILL", "pattern": "Swift"},
    {"label": "SKILL", "pattern": "Kotlin"},
    {"label": "SKILL", "pattern": "R"},
    {"label": "SKILL", "pattern": "MATLAB"},
    {"label": "SKILL", "pattern": "Scala"},
    {"label": "SKILL", "pattern": "PHP"},
    {"label": "SKILL", "pattern": "Ruby"},
    {"label": "SKILL", "pattern": "React"},
    {"label": "SKILL", "pattern": "Angular"},
    {"label": "SKILL", "pattern": "Vue"},
    {"label": "SKILL", "pattern": "Next.js"},
    {"label": "SKILL", "pattern": "Node.js"},
    {"label": "SKILL", "pattern": "Express"},
    {"label": "SKILL", "pattern": "Django"},
    {"label": "SKILL", "pattern": "Flask"},
    {"label": "SKILL", "pattern": "FastAPI"},
    {"label": "SKILL", "pattern": "Spring"},
    {"label": "SKILL", "pattern": "Laravel"},
    {"label": "SKILL", "pattern": "SQL"},
    {"label": "SKILL", "pattern": "MySQL"},
    {"label": "SKILL", "pattern": "PostgreSQL"},
    {"label": "SKILL", "pattern": "MongoDB"},
    {"label": "SKILL", "pattern": "Redis"},
    {"label": "SKILL", "pattern": "Elasticsearch"},
    {"label": "SKILL", "pattern": "SQLite"},
    {"label": "SKILL", "pattern": "DynamoDB"},
    {"label": "SKILL", "pattern": "AWS"},
    {"label": "SKILL", "pattern": "Azure"},
    {"label": "SKILL", "pattern": "GCP"},
    {"label": "SKILL", "pattern": "Docker"},
    {"label": "SKILL", "pattern": "Kubernetes"},
    {"label": "SKILL", "pattern": "Terraform"},
    {"label": "SKILL", "pattern": "Jenkins"},
    {"label": "SKILL", "pattern": "GitHub Actions"},
    {"label": "SKILL", "pattern": "Linux"},
    {"label": "SKILL", "pattern": "Machine Learning"},
    {"label": "SKILL", "pattern": "Deep Learning"},
    {"label": "SKILL", "pattern": "NLP"},
    {"label": "SKILL", "pattern": "Computer Vision"},
    {"label": "SKILL", "pattern": "TensorFlow"},
    {"label": "SKILL", "pattern": "PyTorch"},
    {"label": "SKILL", "pattern": "scikit-learn"},
    {"label": "SKILL", "pattern": "Pandas"},
    {"label": "SKILL", "pattern": "NumPy"},
    {"label": "SKILL", "pattern": "Matplotlib"},
    {"label": "SKILL", "pattern": "Tableau"},
    {"label": "SKILL", "pattern": "Power BI"},
    {"label": "SKILL", "pattern": "Spark"},
    {"label": "SKILL", "pattern": "Hadoop"},
    {"label": "SKILL", "pattern": "Git"},
    {"label": "SKILL", "pattern": "REST API"},
    {"label": "SKILL", "pattern": "GraphQL"},
    {"label": "SKILL", "pattern": "Figma"},
    {"label": "SKILL", "pattern": "Jira"},
    {"label": "SKILL", "pattern": "HTML"},
    {"label": "SKILL", "pattern": "CSS"},
    {"label": "SKILL", "pattern": "Tailwind"},
    {"label": "SKILL", "pattern": "Bootstrap"},
    {"label": "SKILL", "pattern": "microservices"},
    {"label": "SKILL", "pattern": "agile"},
    {"label": "SKILL", "pattern": "scrum"},
]

# Simple keyword fallback list (used when spaCy unavailable)
_SKILLS_FALLBACK = [
    "python", "java", "javascript", "typescript", "c++", "c#", "ruby", "go", "rust", "swift",
    "react", "angular", "vue", "node.js", "express", "django", "flask", "fastapi", "spring",
    "html", "css", "tailwind", "bootstrap", "sass",
    "sql", "mysql", "postgresql", "mongodb", "redis", "elasticsearch",
    "aws", "azure", "gcp", "docker", "kubernetes", "terraform",
    "git", "linux", "bash", "ci/cd", "jenkins", "github actions",
    "machine learning", "deep learning", "nlp", "computer vision", "tensorflow", "pytorch",
    "data analysis", "pandas", "numpy", "matplotlib", "tableau", "power bi",
    "rest api", "graphql", "microservices", "agile", "scrum",
    "figma", "photoshop", "ui/ux",
    "communication", "leadership", "teamwork", "problem solving", "critical thinking",
]

# ---------------------------------------------------------------------------
# Text Extraction
# ---------------------------------------------------------------------------

def extract_text_from_pdf(file_path: str) -> str:
    """Extract text from PDF using pdfplumber."""
    try:
        import pdfplumber
        text = ""
        with pdfplumber.open(file_path) as pdf:
            for page in pdf.pages:
                page_text = page.extract_text()
                if page_text:
                    text += page_text + "\n"
        return text.strip()
    except Exception:
        return ""


def extract_text_from_docx(file_path: str) -> str:
    """Extract text from DOCX using python-docx (paragraphs + tables)."""
    try:
        from docx import Document
        doc = Document(file_path)
        parts = [para.text for para in doc.paragraphs if para.text.strip()]
        for table in doc.tables:
            for row in table.rows:
                for cell in row.cells:
                    if cell.text.strip():
                        parts.append(cell.text.strip())
        return "\n".join(parts).strip()
    except Exception:
        return ""


def extract_resume_text(file_path: str) -> str:
    """Dispatch text extraction based on file extension."""
    ext = os.path.splitext(file_path)[1].lower()
    if ext == ".pdf":
        return extract_text_from_pdf(file_path)
    elif ext in (".docx", ".doc"):
        return extract_text_from_docx(file_path)
    else:
        try:
            with open(file_path, "r", encoding="utf-8") as f:
                return f.read()
        except Exception:
            return ""


# ---------------------------------------------------------------------------
# Contact Info & Sections
# ---------------------------------------------------------------------------

def check_contact_info(text: str) -> dict:
    """Detect presence of contact information in the resume."""
    return {
        "has_email": bool(re.search(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}", text)),
        "has_phone": bool(re.search(r"[\+]?[(]?[0-9]{3}[)]?[-\s\.]?[0-9]{3}[-\s\.]?[0-9]{4,6}", text)),
        "has_linkedin": bool(re.search(r"linkedin\.com/in/[\w-]+", text, re.IGNORECASE)),
        "has_github": bool(re.search(r"github\.com/[\w-]+", text, re.IGNORECASE)),
    }


def detect_sections(text: str) -> dict:
    """Detect common resume sections using regex."""
    section_patterns = {
        "education": r"(?i)(education|academic|qualification|university|degree)",
        "experience": r"(?i)(experience|employment|work\s*history|internship)",
        "skills": r"(?i)(skills|technical\s*skills|technologies|proficienc)",
        "projects": r"(?i)(projects|portfolio|personal\s*projects)",
        "certifications": r"(?i)(certif|license|credential)",
        "summary": r"(?i)(summary|objective|profile|about)",
        "achievements": r"(?i)(achievement|award|honor|accomplishment)",
    }
    return {sec: bool(re.search(pat, text)) for sec, pat in section_patterns.items()}


# ---------------------------------------------------------------------------
# Skill Extraction
# ---------------------------------------------------------------------------

def extract_skills(text: str) -> list[str]:
    """
    Extract skills using spaCy EntityRuler (preferred) or keyword fallback.

    Returns a deduplicated list of skill strings.
    """
    nlp = _get_nlp()
    if nlp is not None:
        try:
            doc = nlp(text[:100_000])
            seen: set[str] = set()
            skills: list[str] = []
            for ent in doc.ents:
                if ent.label_ == "SKILL":
                    key = ent.text.strip().lower()
                    if key not in seen:
                        seen.add(key)
                        skills.append(ent.text.strip())
            # If EntityRuler finds nothing, fall back to keyword match
            if skills:
                return skills[:30]
        except Exception:
            pass

    # Keyword fallback
    text_lower = text.lower()
    return [s for s in _SKILLS_FALLBACK if s.lower() in text_lower]


# ---------------------------------------------------------------------------
# TF-IDF Cosine Similarity (primary ML metric)
# ---------------------------------------------------------------------------

def compute_tfidf_match(resume_text: str, jd_text: str) -> float:
    """
    Compute cosine similarity between resume and JD using TF-IDF.

    Uses scikit-learn TfidfVectorizer with English stopwords and
    unigram+bigram features.

    Returns:
        float: Similarity score in [0, 100].
    """
    try:
        from sklearn.feature_extraction.text import TfidfVectorizer
        from sklearn.metrics.pairwise import cosine_similarity

        vectorizer = TfidfVectorizer(
            stop_words="english",
            ngram_range=(1, 2),
            min_df=1,
            sublinear_tf=True,
        )
        matrix = vectorizer.fit_transform([resume_text, jd_text])
        score = cosine_similarity(matrix[0:1], matrix[1:2])[0][0]
        return float(round(min(score * 100, 100.0), 1))
    except Exception:
        return 65.0  # graceful fallback


# ---------------------------------------------------------------------------
# Missing Keyword Detection
# ---------------------------------------------------------------------------

_STOPWORDS = frozenset({
    "a", "an", "the", "and", "or", "but", "in", "on", "at", "to", "for",
    "of", "with", "by", "is", "are", "was", "were", "be", "been", "being",
    "have", "has", "had", "do", "does", "did", "will", "would", "could",
    "should", "may", "might", "not", "no", "this", "that", "these", "those",
    "such", "than", "too", "very", "just", "can", "experience", "work",
    "years", "required", "responsibilities", "must", "also", "as", "well",
    "ability", "skills", "knowledge", "strong", "good", "excellent",
    "preferred", "looking", "seeking", "candidate", "role", "position",
})


def find_missing_keywords(resume_text: str, jd_text: str, top_n: int = 15) -> list[str]:
    """
    Return important JD keywords that are absent from the resume,
    ranked by TF-IDF weight in the job description.
    """
    if not jd_text.strip():
        return []
    try:
        from sklearn.feature_extraction.text import TfidfVectorizer
        import numpy as np

        vectorizer = TfidfVectorizer(stop_words="english", ngram_range=(1, 1), min_df=1)
        vectorizer.fit([jd_text])
        feature_names = vectorizer.get_feature_names_out()
        weights = vectorizer.transform([jd_text]).toarray()[0]
        sorted_idx = np.argsort(weights)[::-1]

        resume_lower = resume_text.lower()
        missing: list[str] = []
        for idx in sorted_idx:
            token = feature_names[idx]
            if (
                len(token) >= 3
                and token not in _STOPWORDS
                and token.lower() not in resume_lower
                and not token.isdigit()
            ):
                missing.append(token)
            if len(missing) >= top_n:
                break
        return missing
    except Exception:
        return []


# ---------------------------------------------------------------------------
# Formatting Score
# ---------------------------------------------------------------------------

def calculate_formatting_score(text: str) -> tuple[float, list[str]]:
    """
    Score resume formatting quality (0–100) and return improvement suggestions.

    Evaluates: contact info, sections, word count, bullet points, action verbs,
    and quantifiable achievements.
    """
    suggestions: list[str] = []
    score = 0

    # Contact info (20 pts)
    contact = check_contact_info(text)
    if contact["has_email"]:
        score += 10
    else:
        suggestions.append("Add your email address")
    if contact["has_phone"]:
        score += 10
    else:
        suggestions.append("Add your phone number")

    # Sections (25 pts)
    sections = detect_sections(text)
    for sec in ["education", "experience", "skills"]:
        if sections.get(sec):
            score += 7
        else:
            suggestions.append(f"Add a '{sec.title()}' section")
    if sections.get("projects"):
        score += 4
    score = min(score, 35)

    # Word count (15 pts)
    word_count = len(text.split())
    if 200 <= word_count <= 800:
        score += 15
    elif 100 <= word_count < 200:
        score += 8
        suggestions.append("Resume seems too short — aim for 200–800 words")
    elif word_count > 800:
        score += 10
        suggestions.append("Resume is quite long — consider trimming to 1–2 pages")
    else:
        suggestions.append("Resume is very short — add more content")

    # Bullet points + action verbs (20 pts)
    lines = text.split("\n")
    bullet_lines = [l for l in lines if l.strip().startswith(("•", "-", "·", "►", "▪", "*"))]
    bullet_ratio = len(bullet_lines) / max(len(lines), 1)

    action_verbs = [
        "developed", "designed", "implemented", "managed", "created", "built",
        "led", "improved", "increased", "reduced", "achieved", "delivered",
        "analyzed", "optimized", "collaborated", "launched", "deployed",
        "architected", "engineered", "mentored", "automated", "streamlined",
    ]
    text_lower = text.lower()
    action_count = sum(1 for v in action_verbs if v in text_lower)

    if bullet_ratio > 0.1:
        score += 10
    else:
        suggestions.append("Use bullet points to highlight achievements")
    if action_count >= 5:
        score += 10
    elif action_count >= 2:
        score += 5
        suggestions.append("Use more action verbs (e.g., 'Developed', 'Led', 'Implemented')")
    else:
        suggestions.append("Start bullet points with strong action verbs")

    # Quantifiable achievements (20 pts)
    numbers = re.findall(
        r"\d+[%$]|\d+\s*(users|clients|projects|team|members|revenue)", text, re.IGNORECASE
    )
    if len(numbers) >= 3:
        score += 20
    elif len(numbers) >= 1:
        score += 10
        suggestions.append("Add more quantifiable achievements (e.g., 'Improved by 30%')")
    else:
        suggestions.append("Include quantifiable results (e.g., 'Served 500+ users')")

    return float(min(score, 100)), suggestions


# ---------------------------------------------------------------------------
# Keyword Coverage
# ---------------------------------------------------------------------------

def calculate_keyword_coverage(
    resume_skills: list[str], jd_text: Optional[str] = None
) -> tuple[float, list[str]]:
    """
    Compute what fraction of JD-required skills appear in the resume.

    Returns: (score 0–100, list of suggestions)
    """
    if not jd_text:
        count = len(resume_skills)
        if count >= 15:
            return 90.0, []
        elif count >= 10:
            return 75.0, ["Consider adding more relevant technical skills"]
        elif count >= 5:
            return 55.0, ["Add more skills — aim for 10+ relevant technologies"]
        else:
            return 30.0, ["Your skills section needs more keywords"]

    jd_skills = extract_skills(jd_text)
    if not jd_skills:
        return 70.0, ["Could not extract keywords from job description"]

    resume_lower = [s.lower() for s in resume_skills]
    matched = [s for s in jd_skills if s.lower() in resume_lower]
    coverage = len(matched) / len(jd_skills) * 100

    missing_display = [s for s in jd_skills if s.lower() not in resume_lower]
    suggestions: list[str] = []
    if missing_display:
        suggestions.append(f"Missing JD keywords: {', '.join(missing_display[:5])}")

    return float(min(coverage, 100.0)), suggestions


# ---------------------------------------------------------------------------
# Verdict
# ---------------------------------------------------------------------------

def get_verdict(score: float) -> str:
    """Map ATS score to human-readable verdict."""
    if score >= 70:
        return "Strong Match"
    elif score >= 45:
        return "Potential Match"
    else:
        return "Low Match"


# ---------------------------------------------------------------------------
# Main Analysis Pipeline
# ---------------------------------------------------------------------------

def analyze_resume(file_path: str, job_description: Optional[str] = None) -> dict:
    """
    Full resume analysis pipeline.

    Steps:
      1. Extract text from PDF/DOCX.
      2. Extract skills via spaCy EntityRuler (+ fallback).
      3. Detect resume sections.
      4. Score formatting quality.
      5. Compute TF-IDF cosine similarity against JD (primary ML metric).
      6. Compute keyword coverage.
      7. Calculate composite ATS score.
      8. Find missing keywords from JD.

    Returns:
        dict with keys: ats_score, breakdown, suggestions, skills,
        missing_keywords, verdict, sections, resume_text,
        word_count, contact_info.
    """
    # 1. Extract text
    text = extract_resume_text(file_path)
    if not text or len(text.strip()) < 50:
        return {
            "ats_score": 0.0,
            "breakdown": {"tfidf_match": 0.0, "keyword_coverage": 0.0, "formatting": 0.0},
            "suggestions": ["Could not extract text from resume. Please upload a valid PDF or DOCX file."],
            "skills": [],
            "missing_keywords": [],
            "verdict": "Low Match",
            "sections": {},
            "resume_text": text,
            "word_count": 0,
            "contact_info": {},
        }

    # 2. Extract skills
    skills = extract_skills(text)

    # 3. Detect sections
    sections = detect_sections(text)

    # 4. Formatting score
    formatting_score, format_suggestions = calculate_formatting_score(text)

    # 5. TF-IDF similarity
    if job_description and job_description.strip():
        tfidf_score = compute_tfidf_match(text, job_description)
    else:
        tfidf_score = 70.0  # neutral default

    # 6. Keyword coverage
    keyword_score, keyword_suggestions = calculate_keyword_coverage(skills, job_description)

    # 7. Composite ATS score
    ats_score = float(round(0.40 * tfidf_score + 0.30 * keyword_score + 0.30 * formatting_score, 1))

    # 8. Missing keywords
    missing_keywords: list[str] = []
    if job_description and job_description.strip():
        missing_keywords = find_missing_keywords(text, job_description)

    # Compile suggestions
    all_suggestions = format_suggestions + keyword_suggestions
    if not sections.get("summary"):
        all_suggestions.append("Add a professional summary or objective at the top")
    if not check_contact_info(text)["has_linkedin"]:
        all_suggestions.append("Add your LinkedIn profile URL")

    return {
        "ats_score": float(ats_score),
        "breakdown": {
            "tfidf_match": float(round(tfidf_score, 1)),
            "keyword_coverage": float(round(keyword_score, 1)),
            "formatting": float(round(formatting_score, 1)),
        },
        "suggestions": all_suggestions[:10],
        "skills": skills,
        "missing_keywords": missing_keywords,
        "verdict": get_verdict(ats_score),
        "sections": sections,
        "resume_text": text,
        "word_count": len(text.split()),
        "contact_info": check_contact_info(text),
    }
