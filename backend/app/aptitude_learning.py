import re
from typing import Any


SUBJECTS = [
    {
        "id": "quantitative",
        "name": "Quantitative Aptitude",
        "description": "Build speed and accuracy with numerical and mathematical problem solving.",
        "topics": [
            "Number System", "HCF and LCM", "Simplification and Approximation",
            "Percentages", "Ratio and Proportion", "Averages", "Profit, Loss and Discount",
            "Simple Interest", "Compound Interest", "Time and Work", "Pipes and Cisterns",
            "Speed, Time and Distance", "Problems on Trains", "Boats and Streams",
            "Problems on Ages", "Mixtures and Alligation", "Partnership",
            "Permutations and Combinations", "Probability", "Algebra",
            "Linear and Quadratic Equations", "Geometry", "Mensuration", "Logarithms",
            "Surds and Indices", "Progressions and Series", "Problems on Numbers",
            "Data Sufficiency",
        ],
    },
    {
        "id": "logical",
        "name": "Logical Reasoning",
        "description": "Practice patterns, deduction, arrangements, and analytical reasoning.",
        "topics": [
            "Number Series", "Letter Series", "Coding and Decoding", "Analogy",
            "Classification and Odd One Out", "Blood Relations", "Direction Sense",
            "Ranking and Ordering", "Seating Arrangements", "Linear Arrangements",
            "Circular Arrangements", "Puzzles", "Syllogisms", "Statement and Conclusion",
            "Statement and Assumption", "Cause and Effect", "Clocks", "Calendars",
            "Data Sufficiency", "Non-Verbal Reasoning", "Pattern Recognition",
            "Logical Sequences",
        ],
    },
    {
        "id": "verbal",
        "name": "Verbal Ability",
        "description": "Strengthen grammar, vocabulary, reading, and written reasoning.",
        "topics": [
            "Parts of Speech", "Tenses", "Articles", "Prepositions",
            "Subject-Verb Agreement", "Active and Passive Voice",
            "Direct and Indirect Speech", "Error Spotting", "Sentence Correction",
            "Fill in the Blanks", "Synonyms", "Antonyms", "Vocabulary",
            "Idioms and Phrases", "Para Jumbles", "Sentence Completion",
            "Reading Comprehension", "Critical Reasoning",
        ],
    },
    {
        "id": "data-interpretation",
        "name": "Data Interpretation",
        "description": "Read tables and charts, compare values, and calculate insights accurately.",
        "topics": [
            "Tables", "Bar Graphs", "Line Graphs", "Pie Charts", "Mixed Graphs",
            "Caselet-Based Interpretation", "Percentage-Based Data Interpretation",
            "Data Comparison", "Missing Data Problems", "Charts and Tabular Analysis",
        ],
    },
]

SUBTOPIC_OVERRIDES = {
    "quantitative-time-and-work": [
        "Basic work and efficiency", "Work done per day", "Individual and combined work",
        "Efficiency ratios", "Alternate-day work", "Work and wages",
        "Men, women, and children", "Changing efficiency", "Remaining work",
    ],
    "quantitative-speed-time-and-distance": [
        "Speed, distance, and time", "Average speed", "Relative speed", "Races",
        "Circular tracks", "Meeting and overtaking", "Upstream and downstream",
    ],
}

LESSON_CONTENT = {
    "quantitative-percentages": {
        "concepts": [
            "A percentage expresses a quantity per hundred. Convert p% to p/100 before calculating.",
            "For successive changes, apply each percentage to the updated value; do not simply add the rates.",
        ],
        "formulas": [
            {"name": "Percentage of a quantity", "expression": "p% of x = (p / 100) × x"},
            {"name": "Percentage change", "expression": "((new − original) / original) × 100%"},
        ],
        "shortcuts": ["Use 10% as one tenth, 5% as half of 10%, and 1% as one hundredth."],
        "revision": ["Always identify the base quantity before calculating a percentage."],
    },
    "quantitative-ratio-and-proportion": {
        "concepts": [
            "A ratio compares quantities in the same units. Simplify by dividing both terms by their common factor.",
            "A proportion states that two ratios are equal.",
        ],
        "formulas": [{"name": "Equivalent ratios", "expression": "a : b = c : d  ⇒  a × d = b × c"}],
        "shortcuts": ["Convert quantities to matching units before comparing them."],
        "revision": ["A ratio is not a fraction of the total unless the total number of parts is used."],
    },
    "quantitative-averages": {
        "concepts": ["The arithmetic mean shares the total evenly across all observations."],
        "formulas": [{"name": "Arithmetic mean", "expression": "Average = sum of values / number of values"}],
        "shortcuts": ["When one value changes, update the total by the change before dividing."],
        "revision": ["Recover the total with average × count before adding or removing values."],
    },
    "quantitative-profit-loss-and-discount": {
        "concepts": ["Profit and loss are measured against cost price; discount is measured against marked price."],
        "formulas": [
            {"name": "Profit percentage", "expression": "(profit / cost price) × 100%"},
            {"name": "Selling price after discount", "expression": "marked price × (1 − discount rate)"},
        ],
        "shortcuts": ["For a single discount d%, multiply the marked price by (100 − d)/100."],
        "revision": ["Do not use selling price as the base when calculating profit percentage."],
    },
    "quantitative-simple-interest": {
        "concepts": ["Simple interest is calculated on the original principal for every time period."],
        "formulas": [{"name": "Simple interest", "expression": "SI = (P × R × T) / 100"}],
        "shortcuts": ["If only amounts for consecutive years are given, their difference is one year's interest."],
        "revision": ["Keep the rate and time units consistent."],
    },
    "quantitative-compound-interest": {
        "concepts": ["Compound interest adds earned interest to the balance before the next period."],
        "formulas": [{"name": "Annual compounding", "expression": "Amount = P × (1 + R/100)^T"}],
        "shortcuts": ["For two years, compare compound and simple interest to find the interest-on-interest."],
        "revision": ["Check the compounding frequency before applying the annual formula."],
    },
    "quantitative-time-and-work": {
        "concepts": [
            "If a person completes a job in n days, their rate is 1/n of the job per day.",
            "When workers cooperate, add their work rates; convert the combined rate back to time.",
        ],
        "formulas": [{"name": "Work rate", "expression": "Work = rate × time; combined rate = sum of individual rates"}],
        "shortcuts": ["For two workers taking a and b days, combined time is ab/(a+b) days."],
        "revision": ["Add rates, not completion times. Check whether workers act together or on alternate days."],
    },
    "quantitative-problems-on-trains": {
        "concepts": ["A train crossing a point covers its own length; crossing another object covers the sum of lengths."],
        "formulas": [{"name": "Distance travelled", "expression": "distance = speed × time"}],
        "shortcuts": ["Convert km/h to m/s by multiplying by 5/18."],
        "revision": ["Use relative speed when both the train and the object are moving."],
    },
    "logical-number-series": {
        "concepts": ["Look for consistent differences, ratios, alternating patterns, or operations between successive terms."],
        "formulas": [{"name": "First difference", "expression": "Δn = term(n+1) − term(n)"}],
        "shortcuts": ["Check differences first, then second differences, multiplication, and alternating positions."],
        "revision": ["Verify a proposed rule against every available term before extending a series."],
    },
    "logical-coding-and-decoding": {
        "concepts": ["Compare each symbol or letter with its encoded counterpart and identify a repeatable transformation."],
        "formulas": [{"name": "Alphabet position", "expression": "A=1, B=2, …, Z=26"}],
        "shortcuts": ["Test shifts, reversals, and position-wise patterns on more than one example."],
        "revision": ["Apply the same transformation to every character."],
    },
}

QUESTION_TOPIC_MAP = {
    ("quantitative", 1): ("quantitative-problems-on-trains", "Train crossing a point"),
    ("quantitative", 2): ("quantitative-ratio-and-proportion", "Comparing ratios"),
    ("quantitative", 3): ("quantitative-simple-interest", "Principal and annual interest"),
    ("quantitative", 4): ("quantitative-time-and-work", "Combined work rates"),
    ("quantitative", 5): ("quantitative-profit-loss-and-discount", "Profit and selling price"),
    ("logical", 101): ("logical-number-series", "Multiplicative number patterns"),
    ("logical", 102): ("logical-blood-relations", "Family relationships"),
    ("logical", 103): ("logical-coding-and-decoding", "Alphabet shift codes"),
    ("logical", 104): ("logical-letter-series", "Letter and pair sequences"),
    ("logical", 105): ("logical-circular-arrangements", "Circular seating"),
    ("verbal", 201): ("verbal-synonyms", "Word meaning"),
    ("verbal", 202): ("verbal-vocabulary", "Spelling"),
    ("verbal", 203): ("verbal-fill-in-the-blanks", "Context clues"),
    ("verbal", 204): ("verbal-antonyms", "Opposite meanings"),
    ("verbal", 205): ("verbal-subject-verb-agreement", "Agreement in neither/nor clauses"),
}


def slugify(value: str) -> str:
    return re.sub(r"-+", "-", re.sub(r"[^a-z0-9]+", "-", value.casefold())).strip("-")


def get_catalog(question_bank: dict[str, list[dict[str, Any]]]) -> list[dict[str, Any]]:
    questions_by_topic: dict[str, list[dict[str, Any]]] = {}
    for question in get_enriched_questions(question_bank):
        questions_by_topic.setdefault(question["topic_id"], []).append(question)

    catalog = []
    for subject in SUBJECTS:
        topics = []
        for title in subject["topics"]:
            topic_id = f"{subject['id']}-{slugify(title)}"
            questions = questions_by_topic.get(topic_id, [])
            topics.append(
                {
                    "id": topic_id,
                    "name": title,
                    "subject_id": subject["id"],
                    "description": f"Learn core concepts and practice {title.lower()} questions.",
                    "subtopics": SUBTOPIC_OVERRIDES.get(
                        topic_id,
                        [
                            f"{title} fundamentals",
                            f"Common {title.lower()} question patterns",
                            f"Applying {title.lower()} in placement exams",
                        ],
                    ),
                    "question_count": len(questions),
                    "difficulty": (
                        "mixed"
                        if len({q.get("difficulty", "medium") for q in questions}) > 1
                        else questions[0].get("difficulty", "—") if questions else "—"
                    ),
                }
            )
        catalog.append({**subject, "topics": topics})
    return catalog


def get_enriched_questions(
    question_bank: dict[str, list[dict[str, Any]]],
) -> list[dict[str, Any]]:
    enriched = []
    for subject_id, questions in question_bank.items():
        for question in questions:
            topic_id, subtopic = QUESTION_TOPIC_MAP.get(
                (subject_id, question["id"]),
                (
                    f"{subject_id}-{question['topic_id']}"
                    if question.get("topic_id")
                    else None,
                    question.get("subtopic"),
                ),
            )
            if not topic_id:
                continue
            enriched.append(
                {
                    **question,
                    "id": f"{subject_id}-{question['id']}",
                    "subject_id": subject_id,
                    "topic_id": topic_id,
                    "subtopic": subtopic or topic_id,
                    "question_type": question.get("question_type", "multiple_choice"),
                    "estimated_seconds": question.get("estimated_seconds", 90),
                    "exam_tags": question.get("exam_tags", ["general-placement"]),
                    "provenance": question.get(
                        "provenance", "Original practice question from the project question bank."
                    ),
                    "solution_steps": question.get(
                        "solution_steps", [question.get("explanation", "")]
                    ),
                }
            )
    return enriched


def get_lesson(topic_id: str, topic_name: str, questions: list[dict[str, Any]]) -> dict[str, Any]:
    lesson = LESSON_CONTENT.get(topic_id, {})
    solved_examples = [
        {
            "question": question["question"],
            "answer": question["correct_answer"],
            "steps": question.get("solution_steps", [question.get("explanation", "")]),
            "provenance": question.get("provenance", "Original practice question."),
        }
        for question in questions[:2]
    ]
    return {
        "topic_id": topic_id,
        "concepts": lesson.get(
            "concepts",
            [
                f"Start by identifying the information given and what the {topic_name.lower()} problem asks you to find.",
                "Choose a consistent method, show intermediate steps, and check that the result satisfies the original conditions.",
            ],
        ),
        "formulas": lesson.get("formulas", []),
        "shortcuts": lesson.get(
            "shortcuts",
            ["Write down the key conditions first and eliminate answer choices that contradict them."],
        ),
        "solved_examples": solved_examples,
        "revision": lesson.get(
            "revision",
            ["Review the topic fundamentals and verify each answer against the stated conditions."],
        ),
        "content_status": "curated" if topic_id in LESSON_CONTENT else "foundations",
    }
