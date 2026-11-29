export const SUBJECTS = [
  {
    id: 'quantitative',
    name: 'Quantitative Aptitude',
    description: 'Build speed and accuracy with numerical and mathematical problem solving.',
    topics: [
      'Number System', 'HCF and LCM', 'Simplification and Approximation',
      'Percentages', 'Ratio and Proportion', 'Averages', 'Profit, Loss and Discount',
      'Simple Interest', 'Compound Interest', 'Time and Work', 'Pipes and Cisterns',
      'Speed, Time and Distance', 'Problems on Trains', 'Boats and Streams',
      'Problems on Ages', 'Mixtures and Alligation', 'Partnership',
      'Permutations and Combinations', 'Probability', 'Algebra',
      'Linear and Quadratic Equations', 'Geometry', 'Mensuration', 'Logarithms',
      'Surds and Indices', 'Progressions and Series', 'Problems on Numbers',
      'Data Sufficiency',
    ],
  },
  {
    id: 'logical',
    name: 'Logical Reasoning',
    description: 'Practice patterns, deduction, arrangements, and analytical reasoning.',
    topics: [
      'Number Series', 'Letter Series', 'Coding and Decoding', 'Analogy',
      'Classification and Odd One Out', 'Blood Relations', 'Direction Sense',
      'Ranking and Ordering', 'Seating Arrangements', 'Linear Arrangements',
      'Circular Arrangements', 'Puzzles', 'Syllogisms', 'Statement and Conclusion',
      'Statement and Assumption', 'Cause and Effect', 'Clocks', 'Calendars',
      'Data Sufficiency', 'Non-Verbal Reasoning', 'Pattern Recognition',
      'Logical Sequences',
    ],
  },
  {
    id: 'verbal',
    name: 'Verbal Ability',
    description: 'Strengthen grammar, vocabulary, reading, and written reasoning.',
    topics: [
      'Parts of Speech', 'Tenses', 'Articles', 'Prepositions',
      'Subject-Verb Agreement', 'Active and Passive Voice',
      'Direct and Indirect Speech', 'Error Spotting', 'Sentence Correction',
      'Fill in the Blanks', 'Synonyms', 'Antonyms', 'Vocabulary',
      'Idioms and Phrases', 'Para Jumbles', 'Sentence Completion',
      'Reading Comprehension', 'Critical Reasoning',
    ],
  },
  {
    id: 'data-interpretation',
    name: 'Data Interpretation',
    description: 'Read tables and charts, compare values, and calculate insights accurately.',
    topics: [
      'Tables', 'Bar Graphs', 'Line Graphs', 'Pie Charts', 'Mixed Graphs',
      'Caselet-Based Interpretation', 'Percentage-Based Data Interpretation',
      'Data Comparison', 'Missing Data Problems', 'Charts and Tabular Analysis',
    ],
  },
];

const SUBTOPIC_OVERRIDES = {
  'quantitative-time-and-work': [
    'Basic work and efficiency', 'Work done per day', 'Individual and combined work',
    'Efficiency ratios', 'Alternate-day work', 'Work and wages',
    'Men, women, and children', 'Changing efficiency', 'Remaining work',
  ],
  'quantitative-speed-time-and-distance': [
    'Speed, distance, and time', 'Average speed', 'Relative speed', 'Races',
    'Circular tracks', 'Meeting and overtaking', 'Upstream and downstream',
  ],
};

const LESSON_CONTENT = {
  'quantitative-percentages': {
    concepts: [
      'A percentage expresses a quantity per hundred. Convert p% to p/100 before calculating.',
      'For successive changes, apply each percentage to the updated value; do not simply add the rates.',
    ],
    formulas: [
      { name: 'Percentage of a quantity', expression: 'p% of x = (p / 100) × x' },
      { name: 'Percentage change', expression: '((new − original) / original) × 100%' },
    ],
    shortcuts: ['Use 10% as one tenth, 5% as half of 10%, and 1% as one hundredth.'],
    revision: ['Always identify the base quantity before calculating a percentage.'],
  },
  'quantitative-ratio-and-proportion': {
    concepts: [
      'A ratio compares quantities in the same units. Simplify by dividing both terms by their common factor.',
      'A proportion states that two ratios are equal.',
    ],
    formulas: [{ name: 'Equivalent ratios', expression: 'a : b = c : d  ⇒  a × d = b × c' }],
    shortcuts: ['Convert quantities to matching units before comparing them.'],
    revision: ['A ratio is not a fraction of the total unless the total number of parts is used.'],
  },
  'quantitative-averages': {
    concepts: ['The arithmetic mean shares the total evenly across all observations.'],
    formulas: [{ name: 'Arithmetic mean', expression: 'Average = sum of values / number of values' }],
    shortcuts: ['When one value changes, update the total by the change before dividing.'],
    revision: ['Recover the total with average × count before adding or removing values.'],
  },
  'quantitative-profit-loss-and-discount': {
    concepts: ['Profit and loss are measured against cost price; discount is measured against marked price.'],
    formulas: [
      { name: 'Profit percentage', expression: '(profit / cost price) × 100%' },
      { name: 'Selling price after discount', expression: 'marked price × (1 − discount rate)' },
    ],
    shortcuts: ['For a single discount d%, multiply the marked price by (100 − d)/100.'],
    revision: ['Do not use selling price as the base when calculating profit percentage.'],
  },
  'quantitative-simple-interest': {
    concepts: ['Simple interest is calculated on the original principal for every time period.'],
    formulas: [{ name: 'Simple interest', expression: 'SI = (P × R × T) / 100' }],
    shortcuts: ["If only amounts for consecutive years are given, their difference is one year's interest."],
    revision: ['Keep the rate and time units consistent.'],
  },
  'quantitative-compound-interest': {
    concepts: ['Compound interest adds earned interest to the balance before the next period.'],
    formulas: [{ name: 'Annual compounding', expression: 'Amount = P × (1 + R/100)^T' }],
    shortcuts: ['For two years, compare compound and simple interest to find the interest-on-interest.'],
    revision: ['Check the compounding frequency before applying the annual formula.'],
  },
  'quantitative-time-and-work': {
    concepts: [
      'If a person completes a job in n days, their rate is 1/n of the job per day.',
      'When workers cooperate, add their work rates; convert the combined rate back to time.',
    ],
    formulas: [{ name: 'Work rate', expression: 'Work = rate × time; combined rate = sum of individual rates' }],
    shortcuts: ['For two workers taking a and b days, combined time is ab/(a+b) days.'],
    revision: ['Add rates, not completion times. Check whether workers act together or on alternate days.'],
  },
  'quantitative-problems-on-trains': {
    concepts: ['A train crossing a point covers its own length; crossing another object covers the sum of lengths.'],
    formulas: [{ name: 'Distance travelled', expression: 'distance = speed × time' }],
    shortcuts: ['Convert km/h to m/s by multiplying by 5/18.'],
    revision: ['Use relative speed when both the train and the object are moving.'],
  },
  'logical-number-series': {
    concepts: ['Look for consistent differences, ratios, alternating patterns, or operations between successive terms.'],
    formulas: [{ name: 'First difference', expression: 'Δn = term(n+1) − term(n)' }],
    shortcuts: ['Check differences first, then second differences, multiplication, and alternating positions.'],
    revision: ['Verify a proposed rule against every available term before extending a series.'],
  },
  'logical-coding-and-decoding': {
    concepts: ['Compare each symbol or letter with its encoded counterpart and identify a repeatable transformation.'],
    formulas: [{ name: 'Alphabet position', expression: 'A=1, B=2, …, Z=26' }],
    shortcuts: ['Test shifts, reversals, and position-wise patterns on more than one example.'],
    revision: ['Apply the same transformation to every character.'],
  },
};

const QUESTION_TOPIC_MAP = {
  'quantitative:1': ['quantitative-problems-on-trains', 'Train crossing a point'],
  'quantitative:2': ['quantitative-ratio-and-proportion', 'Comparing ratios'],
  'quantitative:3': ['quantitative-simple-interest', 'Principal and annual interest'],
  'quantitative:4': ['quantitative-time-and-work', 'Combined work rates'],
  'quantitative:5': ['quantitative-profit-loss-and-discount', 'Profit and selling price'],
  'logical:101': ['logical-number-series', 'Multiplicative number patterns'],
  'logical:102': ['logical-blood-relations', 'Family relationships'],
  'logical:103': ['logical-coding-and-decoding', 'Alphabet shift codes'],
  'logical:104': ['logical-letter-series', 'Letter and pair sequences'],
  'logical:105': ['logical-circular-arrangements', 'Circular seating'],
  'verbal:201': ['verbal-synonyms', 'Word meaning'],
  'verbal:202': ['verbal-vocabulary', 'Spelling'],
  'verbal:203': ['verbal-fill-in-the-blanks', 'Context clues'],
  'verbal:204': ['verbal-antonyms', 'Opposite meanings'],
  'verbal:205': ['verbal-subject-verb-agreement', 'Agreement in neither/nor clauses'],
};

function slugify(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
}

export function getEnrichedQuestions(questionBank) {
  const enriched = [];
  for (const [subjectId, questions] of Object.entries(questionBank || {})) {
    for (const q of questions) {
      const mapped = QUESTION_TOPIC_MAP[`${subjectId}:${q.id}`];
      const topicId = mapped ? mapped[0] : q.topic_id ? `${subjectId}-${q.topic_id}` : null;
      const subtopic = mapped ? mapped[1] : q.subtopic;
      if (!topicId) continue;
      enriched.push({
        ...q,
        id: `${subjectId}-${q.id}`,
        subject_id: subjectId,
        topic_id: topicId,
        subtopic: subtopic || topicId,
        question_type: q.question_type || 'multiple_choice',
        estimated_seconds: q.estimated_seconds || 90,
        exam_tags: q.exam_tags || ['general-placement'],
        provenance: q.provenance || 'Original practice question from the project question bank.',
        solution_steps: q.solution_steps || [q.explanation || ''],
      });
    }
  }
  return enriched;
}

export function getCatalog(questionBank) {
  const byTopic = new Map();
  for (const q of getEnrichedQuestions(questionBank)) {
    if (!byTopic.has(q.topic_id)) byTopic.set(q.topic_id, []);
    byTopic.get(q.topic_id).push(q);
  }

  return SUBJECTS.map((subject) => ({
    ...subject,
    topics: subject.topics.map((title) => {
      const topicId = `${subject.id}-${slugify(title)}`;
      const questions = byTopic.get(topicId) || [];
      const difficulties = new Set(questions.map((q) => q.difficulty || 'medium'));
      return {
        id: topicId,
        name: title,
        subject_id: subject.id,
        description: `Learn core concepts and practice ${title.toLowerCase()} questions.`,
        subtopics: SUBTOPIC_OVERRIDES[topicId] || [
          `${title} fundamentals`,
          `Common ${title.toLowerCase()} question patterns`,
          `Applying ${title.toLowerCase()} in placement exams`,
        ],
        question_count: questions.length,
        difficulty: difficulties.size > 1 ? 'mixed' : questions[0]?.difficulty || '—',
      };
    }),
  }));
}

export function getLesson(topicId, topicName, questions) {
  const lesson = LESSON_CONTENT[topicId] || {};
  const solvedExamples = questions.slice(0, 2).map((q) => ({
    question: q.question,
    answer: q.correct_answer,
    steps: q.solution_steps || [q.explanation || ''],
    provenance: q.provenance || 'Original practice question.',
  }));
  return {
    topic_id: topicId,
    concepts: lesson.concepts || [
      `Start by identifying the information given and what the ${topicName.toLowerCase()} problem asks you to find.`,
      'Choose a consistent method, show intermediate steps, and check that the result satisfies the original conditions.',
    ],
    formulas: lesson.formulas || [],
    shortcuts: lesson.shortcuts || [
      'Write down the key conditions first and eliminate answer choices that contradict them.',
    ],
    solved_examples: solvedExamples,
    revision: lesson.revision || [
      'Review the topic fundamentals and verify each answer against the stated conditions.',
    ],
    content_status: LESSON_CONTENT[topicId] ? 'curated' : 'foundations',
  };
}
