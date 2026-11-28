import html
import json
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.platypus import (
    KeepTogether,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
)


BACKEND_DIR = Path(__file__).resolve().parent
QUESTION_FILE = BACKEND_DIR / "data" / "aptitude_questions.json"
OUTPUT_DIR = BACKEND_DIR.parent / "frontend" / "public" / "aptitude-pdfs"

CATEGORY_FILES = {
    "quantitative": ("quantitative-aptitude.pdf", "Quantitative Aptitude"),
    "logical": ("logical-reasoning.pdf", "Logical Reasoning"),
    "verbal": ("verbal-ability.pdf", "Verbal Ability"),
}


def paragraph_text(value: str) -> str:
    return html.escape(value).replace("\n", "<br/>")


def build_styles():
    styles = getSampleStyleSheet()
    styles.add(
        ParagraphStyle(
            name="GuideTitle",
            parent=styles["Title"],
            alignment=TA_CENTER,
            textColor=colors.HexColor("#183B66"),
            fontSize=22,
            leading=28,
            spaceAfter=12,
        )
    )
    styles.add(
        ParagraphStyle(
            name="QuestionHeading",
            parent=styles["Heading2"],
            textColor=colors.HexColor("#183B66"),
            fontSize=12,
            leading=16,
            spaceBefore=12,
            spaceAfter=6,
        )
    )
    styles.add(
        ParagraphStyle(
            name="QuestionBody",
            parent=styles["BodyText"],
            fontSize=10,
            leading=15,
            spaceAfter=5,
        )
    )
    styles.add(
        ParagraphStyle(
            name="Solution",
            parent=styles["BodyText"],
            fontSize=9,
            leading=14,
            leftIndent=10,
            textColor=colors.HexColor("#23543A"),
            spaceAfter=5,
        )
    )
    return styles


def generate_guide(category: str, questions: list[dict]) -> Path:
    filename, title = CATEGORY_FILES[category]
    output_path = OUTPUT_DIR / filename
    styles = build_styles()
    document = SimpleDocTemplate(
        str(output_path),
        pagesize=letter,
        rightMargin=0.7 * inch,
        leftMargin=0.7 * inch,
        topMargin=0.7 * inch,
        bottomMargin=0.7 * inch,
        title=f"{title} Study Guide",
        author="PlaceMentor AI",
    )

    story = [
        Paragraph(paragraph_text(title), styles["GuideTitle"]),
        Paragraph(
            f"This study guide contains {len(questions)} practice questions from "
            "the PlaceMentor aptitude question bank. Try each question before "
            "checking its answer and worked explanation.",
            styles["BodyText"],
        ),
        Spacer(1, 12),
    ]

    for index, question in enumerate(questions, start=1):
        difficulty = str(question.get("difficulty", "medium")).capitalize()
        block = [
            Paragraph(
                f"Question {index} <font color='#64748B'>({paragraph_text(difficulty)})</font>",
                styles["QuestionHeading"],
            ),
            Paragraph(paragraph_text(question["question"]), styles["QuestionBody"]),
        ]
        block.extend(
            Paragraph(
                f"{option_index}. {paragraph_text(option)}",
                styles["QuestionBody"],
            )
            for option_index, option in enumerate(question["options"], start=1)
        )
        block.extend(
            [
                Paragraph(
                    f"<b>Answer:</b> {paragraph_text(question['correct_answer'])}",
                    styles["Solution"],
                ),
                Paragraph(
                    f"<b>Explanation:</b> {paragraph_text(question.get('explanation', ''))}",
                    styles["Solution"],
                ),
                Spacer(1, 8),
            ]
        )
        story.append(KeepTogether(block))

    document.build(story)
    return output_path


def main() -> None:
    with QUESTION_FILE.open(encoding="utf-8") as question_file:
        question_bank = json.load(question_file)

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    for category, (filename, _) in CATEGORY_FILES.items():
        questions = question_bank.get(category)
        if not isinstance(questions, list) or not questions:
            raise ValueError(f"No aptitude questions found for category '{category}'.")
        generated_path = generate_guide(category, questions)
        print(f"Generated {generated_path.name}: {len(questions)} questions")


if __name__ == "__main__":
    main()
