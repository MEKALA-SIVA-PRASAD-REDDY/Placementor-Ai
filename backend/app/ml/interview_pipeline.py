"""
Mock Interview Scoring Pipeline — text-based with NLP analysis.

Scoring: Interview = 0.4×relevance + 0.25×completeness + 0.2×grammar + 0.15×filler_score
"""

import re
import json
import urllib.error
import urllib.request
from typing import Optional
from app.core.config import settings

_embedder = None


def _get_embedder():
    global _embedder
    if _embedder is None:
        try:
            from sentence_transformers import SentenceTransformer
            _embedder = SentenceTransformer("all-MiniLM-L6-v2")
        except Exception:
            _embedder = None
    return _embedder


def score_relevance(answer: str, key_points: list) -> float:
    """Score answer relevance against key points using semantic similarity."""
    embedder = _get_embedder()
    if embedder is None or not key_points:
        return 60.0  # fallback
    
    try:
        import numpy as np
        answer_emb = embedder.encode([answer])
        points_emb = embedder.encode(key_points)
        
        # Max similarity across key points
        similarities = []
        for p_emb in points_emb:
            sim = np.dot(answer_emb[0], p_emb) / (
                np.linalg.norm(answer_emb[0]) * np.linalg.norm(p_emb)
            )
            similarities.append(sim)
        
        # Average of top similarities
        avg_sim = float(np.mean(sorted(similarities, reverse=True)[:3]))
        return float(max(0, min(100, (avg_sim + 1) * 50)))
    except Exception:
        return 60.0


def score_completeness(answer: str, expected_concepts: list) -> float:
    """Score how many expected concepts are covered in the answer."""
    if not expected_concepts:
        return 70.0
    
    answer_lower = answer.lower()
    covered = sum(1 for concept in expected_concepts if concept.lower() in answer_lower)
    return min(100, covered / len(expected_concepts) * 100)


def score_grammar(text: str) -> tuple:
    """Score grammar using language_tool_python."""
    try:
        import language_tool_python
        tool = language_tool_python.LanguageTool('en-US')
        matches = tool.check(text)
        
        # Score: fewer errors = higher score
        word_count = max(len(text.split()), 1)
        error_rate = len(matches) / word_count
        score = float(max(0, 100 - error_rate * 500))
        
        errors = [{"message": m.message, "suggestion": m.replacements[:2] if m.replacements else []} 
                   for m in matches[:5]]
        
        return score, errors
    except Exception:
        # LanguageTool not available — basic checks
        errors = []
        score = 80  # Default decent score
        
        # Check for basic issues
        sentences = text.split('.')
        for s in sentences:
            s = s.strip()
            if s and s[0].islower():
                errors.append({"message": "Sentence should start with capital letter", "suggestion": []})
                score -= 5
        
        return float(max(0, score)), errors


def score_filler_words(text: str) -> tuple:
    """Detect and score filler word usage."""
    fillers = ['um', 'uh', 'like', 'you know', 'basically', 'actually', 'literally',
               'sort of', 'kind of', 'i mean', 'right', 'well', 'so basically']
    
    text_lower = text.lower()
    word_count = max(len(text.split()), 1)
    
    filler_count = 0
    found_fillers = []
    for filler in fillers:
        count = text_lower.count(filler)
        if count > 0:
            filler_count += count
            found_fillers.append(f"'{filler}' ({count}x)")
    
    filler_rate = filler_count / word_count
    score = max(0, 100 - filler_rate * 1000)
    
    return score, found_fillers


def analyze_answer(answer: str, question_data: dict) -> dict:
    """
    Analyze a single interview answer.
    question_data should have: key_points, expected_concepts
    """
    key_points = question_data.get("key_points", [])
    expected_concepts = question_data.get("expected_concepts", [])
    
    # Individual scores
    relevance = score_relevance(answer, key_points)
    completeness = score_completeness(answer, expected_concepts)
    grammar_score, grammar_errors = score_grammar(answer)
    filler_score, found_fillers = score_filler_words(answer)
    
    # Composite score
    overall = float(round(
        0.4 * relevance + 0.25 * completeness + 0.2 * grammar_score + 0.15 * filler_score, 1
    ))
    
    # Generate feedback
    feedback = []
    if relevance < 50:
        feedback.append("Your answer could be more relevant to the question. Try addressing the key points directly.")
    elif relevance < 75:
        feedback.append("Good start, but try to address more of the key aspects of the question.")
    
    if completeness < 50:
        feedback.append("Try to cover more important concepts in your answer.")
    
    if grammar_score < 60:
        feedback.append("Work on grammar and sentence structure for clearer communication.")
    
    if filler_score < 70 and found_fillers:
        feedback.append(f"Reduce filler words: {', '.join(found_fillers[:3])}")
    
    word_count = len(answer.split())
    if word_count < 30:
        feedback.append("Your answer is quite brief. Try to elaborate more with examples and details.")
    elif word_count > 300:
        feedback.append("Your answer is quite long. Try to be more concise while keeping key points.")
    
    if not feedback:
        feedback.append("Strong answer! Good coverage of key points with clear communication.")

    local_feedback = _get_local_feedback(answer, question_data, overall)
    if local_feedback:
        feedback.insert(0, local_feedback)
    
    return {
        "relevance": float(round(relevance, 1)),
        "completeness": float(round(completeness, 1)),
        "grammar": float(round(grammar_score, 1)),
        "filler_score": float(round(filler_score, 1)),
        "overall": float(overall),
        "feedback": feedback,
        "grammar_errors": grammar_errors,
        "filler_words": found_fillers,
        "word_count": word_count,
    }


def _get_local_feedback(answer: str, question_data: dict, overall: float) -> Optional[str]:
    """Ask a locally running Ollama model for one concise coaching insight."""
    prompt = (
        "You are a mock interview coach. Give exactly one concise, practical sentence "
        "of feedback for this answer. Do not score it, greet the user, or use markdown.\n"
        f"Question: {question_data.get('question', '')}\n"
        f"Answer: {answer}\n"
        f"Deterministic score: {overall}/100"
    )
    payload = json.dumps({
        "model": settings.OLLAMA_MODEL,
        "prompt": prompt,
        "stream": False,
        "options": {"temperature": 0.2},
    }).encode("utf-8")

    try:
        request = urllib.request.Request(
            f"{settings.OLLAMA_URL.rstrip('/')}/api/generate",
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(request, timeout=8) as response:
            result = json.loads(response.read().decode("utf-8"))
        feedback = result.get("response", "").strip().replace("\n", " ")
        return feedback[:400] if feedback else None
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError):
        return None
