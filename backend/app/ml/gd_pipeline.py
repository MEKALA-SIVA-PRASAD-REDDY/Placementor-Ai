"""
GD (Group Discussion) Scoring Pipeline — scripted participants with NLP scoring.

Scoring: GD = 0.35×relevance + 0.25×initiative + 0.2×engagement + 0.2×fluency
"""

import re
import random
from typing import Optional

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


def get_ai_response(topic_data: dict, participant: str, turn: int, student_text: str, transcript: list) -> str:
    """Generate a scripted AI participant response based on pre-written talking points."""
    participants = topic_data.get("participants", {})
    participant_data = participants.get(participant, {})
    talking_points = participant_data.get("talking_points", [])
    
    if not talking_points:
        return f"That's an interesting perspective. I'd like to add that this topic requires careful consideration from multiple angles."
    
    # Cycle through talking points based on turn
    point_index = (turn // 2) % len(talking_points)
    base_response = talking_points[point_index]
    
    # Add a contextual connector based on what student said
    connectors = [
        f"Building on that point, ",
        f"I see your perspective. However, ",
        f"That's a valid point. Additionally, ",
        f"I agree partially, but let me add that ",
        f"While that's true, we should also consider that ",
    ]
    
    connector = random.choice(connectors)
    return connector + base_response


def score_topic_relevance(student_turns: list, topic_keywords: list) -> float:
    """Score how relevant the student's contributions are to the topic."""
    if not student_turns or not topic_keywords:
        return 50.0
    
    all_text = " ".join(student_turns).lower()
    matched = sum(1 for kw in topic_keywords if kw.lower() in all_text)
    
    if not topic_keywords:
        return 70.0
    
    return min(100, matched / len(topic_keywords) * 100)


def score_engagement(student_text: str, previous_ai_text: str) -> float:
    """Score how well student engages with the previous speaker's point."""
    embedder = _get_embedder()
    if embedder is None or not previous_ai_text:
        return 60.0
    
    try:
        import numpy as np
        student_emb = embedder.encode([student_text])
        ai_emb = embedder.encode([previous_ai_text])
        
        sim = np.dot(student_emb[0], ai_emb[0]) / (
            np.linalg.norm(student_emb[0]) * np.linalg.norm(ai_emb[0])
        )
        return float(max(0, min(100, (sim + 1) * 50)))
    except Exception:
        return 60.0


def score_initiative(student_turns: int, total_turns: int) -> float:
    """Score based on participation rate."""
    if total_turns == 0:
        return 0
    
    participation_rate = student_turns / total_turns
    # Ideal participation ~40-50% (not dominating, not silent)
    if 0.3 <= participation_rate <= 0.5:
        return 100
    elif 0.2 <= participation_rate < 0.3 or 0.5 < participation_rate <= 0.6:
        return 80
    elif participation_rate < 0.2:
        return 40
    else:
        return 60  # Over-dominating


def score_fluency(text: str) -> float:
    """Score text fluency (grammar + filler words)."""
    from app.ml.interview_pipeline import score_grammar, score_filler_words
    grammar, _ = score_grammar(text)
    filler, _ = score_filler_words(text)
    return (grammar + filler) / 2


def analyze_gd_session(transcript: list, topic_data: dict) -> dict:
    """Analyze a complete GD session and return scores."""
    student_turns = [t for t in transcript if t.get("speaker") == "student"]
    ai_turns = [t for t in transcript if t.get("speaker") != "student"]
    
    student_texts = [t["text"] for t in student_turns]
    all_student_text = " ".join(student_texts)
    
    # Topic relevance
    topic_keywords = topic_data.get("keywords", [])
    relevance = score_topic_relevance(student_texts, topic_keywords)
    
    # Initiative
    initiative = score_initiative(len(student_turns), len(transcript))
    
    # Engagement (average across turns)
    engagement_scores = []
    for i, turn in enumerate(transcript):
        if turn.get("speaker") == "student" and i > 0:
            prev_text = transcript[i-1].get("text", "")
            eng = score_engagement(turn["text"], prev_text)
            engagement_scores.append(eng)
    engagement = sum(engagement_scores) / max(len(engagement_scores), 1)
    
    # Fluency
    fluency = score_fluency(all_student_text) if all_student_text else 50
    
    # Overall
    overall = float(round(
        0.35 * relevance + 0.25 * initiative + 0.2 * engagement + 0.2 * fluency, 1
    ))
    
    # Feedback
    feedback = []
    if relevance < 60:
        feedback.append("Try to stay more focused on the discussion topic.")
    if initiative < 50:
        feedback.append("Participate more actively — aim to contribute to 30-50% of turns.")
    if engagement < 60:
        feedback.append("Build on what other participants say rather than introducing unrelated points.")
    if fluency < 60:
        feedback.append("Work on expressing your ideas more clearly and concisely.")
    if not feedback:
        feedback.append("Great discussion performance! You maintained relevance and engaged well with other participants.")
    
    return {
        "relevance": float(round(relevance, 1)),
        "initiative": float(round(initiative, 1)),
        "engagement": float(round(engagement, 1)),
        "fluency": float(round(fluency, 1)),
        "overall": float(overall),
        "feedback": feedback,
        "student_turns_count": len(student_turns),
        "total_turns": len(transcript),
        "word_count": len(all_student_text.split()),
    }
