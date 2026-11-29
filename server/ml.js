import zlib from 'node:zlib';
import AdmZip from 'adm-zip';

const SKILLS_TAXONOMY = [
  'Python', 'Java', 'JavaScript', 'TypeScript', 'C++', 'C#', 'Go', 'Rust', 'Swift', 'Kotlin',
  'R', 'MATLAB', 'Scala', 'PHP', 'Ruby', 'React', 'Angular', 'Vue', 'Next.js', 'Node.js',
  'Express', 'Django', 'Flask', 'FastAPI', 'Spring', 'Laravel', 'SQL', 'MySQL', 'PostgreSQL',
  'MongoDB', 'Redis', 'Elasticsearch', 'SQLite', 'DynamoDB', 'AWS', 'Azure', 'GCP', 'Docker',
  'Kubernetes', 'Terraform', 'Jenkins', 'GitHub Actions', 'Linux', 'Machine Learning',
  'Deep Learning', 'NLP', 'Computer Vision', 'TensorFlow', 'PyTorch', 'scikit-learn', 'Pandas',
  'NumPy', 'Matplotlib', 'Tableau', 'Power BI', 'Spark', 'Hadoop', 'Git', 'REST API',
  'GraphQL', 'Figma', 'Jira', 'HTML', 'CSS', 'Tailwind', 'Bootstrap', 'Microservices',
  'Agile', 'Scrum', 'Communication', 'Leadership', 'Teamwork', 'Problem Solving',
];

const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by',
  'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does',
  'did', 'will', 'would', 'could', 'should', 'may', 'might', 'not', 'no', 'this', 'that',
  'these', 'those', 'such', 'than', 'too', 'very', 'just', 'can', 'experience', 'work',
  'years', 'required', 'responsibilities', 'must', 'also', 'as', 'well', 'ability',
  'skills', 'knowledge', 'strong', 'good', 'excellent', 'preferred', 'looking', 'seeking',
  'candidate', 'role', 'position', 'from', 'into', 'our', 'your', 'their', 'about',
]);

function extractTextFromPdfBuffer(buffer) {
  const latin = buffer.toString('latin1');
  const chunks = [];

  // 1. Decompress FlateDecode streams and extract literal strings inside (...) Tj / TJ
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match;
  while ((match = streamRegex.exec(latin)) !== null) {
    const rawStream = Buffer.from(match[1], 'latin1');
    let content = match[1];
    try {
      content = zlib.inflateSync(rawStream).toString('latin1');
    } catch {
      try {
        content = zlib.inflateRawSync(rawStream).toString('latin1');
      } catch {
        // Keep raw stream text if not compressed
      }
    }
    const textOps = content.match(/\(([^()]*)\)\s*(?:Tj|'|")|\[([^\]]*)\]\s*TJ/g);
    if (textOps) {
      for (const op of textOps) {
        const innerMatches = op.match(/\(([^()]*)\)/g);
        if (innerMatches) {
          for (const str of innerMatches) {
            const cleaned = str
              .slice(1, -1)
              .replace(/\\n/g, '\n')
              .replace(/\\r/g, '')
              .replace(/\\t/g, ' ')
              .replace(/\\([()\\])/g, '$1');
            if (cleaned.trim()) chunks.push(cleaned);
          }
        }
      }
    }
  }

  let extracted = chunks.join(' ').replace(/\s+/g, ' ').trim();
  if (extracted.length < 40) {
    // Fallback: grab printable ASCII runs from PDF buffer
    const asciiRuns = latin.match(/[A-Za-z0-9@.,:;!?/+\-_() \n]{6,}/g) || [];
    const filtered = asciiRuns.filter(
      (s) => !/^(obj|endobj|stream|endstream|xref|trailer|FlateDecode|Font|Catalog)/.test(s.trim())
    );
    extracted = filtered.join(' ').replace(/\s+/g, ' ').trim();
  }
  return extracted;
}

function extractTextFromDocxBuffer(buffer) {
  try {
    const zip = new AdmZip(buffer);
    const entry = zip.getEntry('word/document.xml');
    if (!entry) return '';
    const xml = entry.getData().toString('utf8');
    return xml
      .replace(/<\/w:p>/g, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n\s+/g, '\n')
      .trim();
  } catch {
    return '';
  }
}

export function extractResumeText(buffer, filename = '') {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.pdf')) {
    return extractTextFromPdfBuffer(buffer);
  }
  if (lower.endsWith('.docx') || lower.endsWith('.doc')) {
    const docx = extractTextFromDocxBuffer(buffer);
    if (docx) return docx;
  }
  return buffer.toString('utf8').trim();
}

export function checkContactInfo(text) {
  return {
    has_email: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(text),
    has_phone: /[+]?[(]?[0-9]{3}[)]?[-\s.]?[0-9]{3}[-\s.]?[0-9]{4,6}/.test(text),
    has_linkedin: /linkedin\.com\/in\/[\w-]+/i.test(text),
    has_github: /github\.com\/[\w-]+/i.test(text),
  };
}

export function detectSections(text) {
  const patterns = {
    education: /(education|academic|qualification|university|degree)/i,
    experience: /(experience|employment|work\s*history|internship)/i,
    skills: /(skills|technical\s*skills|technologies|proficienc)/i,
    projects: /(projects|portfolio|personal\s*projects)/i,
    certifications: /(certif|license|credential)/i,
    summary: /(summary|objective|profile|about)/i,
    achievements: /(achievement|award|honor|accomplishment)/i,
  };
  const result = {};
  for (const [sec, re] of Object.entries(patterns)) {
    result[sec] = re.test(text);
  }
  return result;
}

export function extractSkills(text) {
  const lower = text.toLowerCase();
  const found = [];
  for (const skill of SKILLS_TAXONOMY) {
    const escaped = skill.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = /^[a-z0-9]+$/.test(skill.toLowerCase())
      ? new RegExp(`\\b${escaped}\\b`, 'i')
      : new RegExp(escaped, 'i');
    if (regex.test(lower)) {
      found.push(skill);
    }
  }
  return found.slice(0, 30);
}

function tokenizeNgrams(text) {
  const words = (text.toLowerCase().match(/[a-z0-9+#.]{2,}/g) || []).filter(
    (w) => !STOPWORDS.has(w)
  );
  const tokens = [...words];
  for (let i = 0; i < words.length - 1; i++) {
    tokens.push(`${words[i]} ${words[i + 1]}`);
  }
  return tokens;
}

export function computeTfidfMatch(resumeText, jdText) {
  const rTokens = tokenizeNgrams(resumeText);
  const jTokens = tokenizeNgrams(jdText);
  if (!rTokens.length || !jTokens.length) return 65.0;

  const docs = [rTokens, jTokens];
  const vocab = new Set([...rTokens, ...jTokens]);
  const vecs = docs.map((tokens) => {
    const tf = new Map();
    for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
    const vec = new Map();
    for (const term of vocab) {
      const count = tf.get(term) || 0;
      if (count === 0) continue;
      const df = (rTokens.includes(term) ? 1 : 0) + (jTokens.includes(term) ? 1 : 0);
      const idf = Math.log((2 + 1) / (df + 1)) + 1;
      vec.set(term, (1 + Math.log(count)) * idf);
    }
    return vec;
  });

  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [term, a] of vecs[0]) {
    normA += a * a;
    if (vecs[1].has(term)) dot += a * vecs[1].get(term);
  }
  for (const b of vecs[1].values()) normB += b * b;
  const sim = normA && normB ? dot / (Math.sqrt(normA) * Math.sqrt(normB)) : 0;
  return Number(Math.min(sim * 100, 100).toFixed(1));
}

export function findMissingKeywords(resumeText, jdText, topN = 15) {
  if (!jdText || !jdText.trim()) return [];
  const resumeLower = resumeText.toLowerCase();
  const jdWords = (jdText.toLowerCase().match(/[a-z]{3,}/g) || []).filter(
    (w) => !STOPWORDS.has(w)
  );
  const counts = new Map();
  for (const w of jdWords) counts.set(w, (counts.get(w) || 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([w]) => w)
    .filter((w) => !resumeLower.includes(w))
    .slice(0, topN);
}

function calculateFormattingScore(text) {
  const suggestions = [];
  let score = 0;
  const contact = checkContactInfo(text);
  if (contact.has_email) score += 10;
  else suggestions.push('Add your email address');
  if (contact.has_phone) score += 10;
  else suggestions.push('Add your phone number');

  const sections = detectSections(text);
  for (const sec of ['education', 'experience', 'skills']) {
    if (sections[sec]) score += 7;
    else suggestions.push(`Add a '${sec[0].toUpperCase()}${sec.slice(1)}' section`);
  }
  if (sections.projects) score += 4;
  score = Math.min(score, 35);

  const words = text.trim().split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  if (wordCount >= 200 && wordCount <= 800) {
    score += 15;
  } else if (wordCount >= 100 && wordCount < 200) {
    score += 8;
    suggestions.push('Resume seems too short — aim for 200–800 words');
  } else if (wordCount > 800) {
    score += 10;
    suggestions.push('Resume is quite long — consider trimming to 1–2 pages');
  } else {
    suggestions.push('Resume is very short — add more content');
  }

  const lines = text.split('\n');
  const bulletLines = lines.filter((l) => /^[•\-·►▪*]/.test(l.trim()));
  const bulletRatio = bulletLines.length / Math.max(lines.length, 1);
  const actionVerbs = [
    'developed', 'designed', 'implemented', 'managed', 'created', 'built',
    'led', 'improved', 'increased', 'reduced', 'achieved', 'delivered',
    'analyzed', 'optimized', 'collaborated', 'launched', 'deployed',
    'architected', 'engineered', 'mentored', 'automated', 'streamlined',
  ];
  const lower = text.toLowerCase();
  const actionCount = actionVerbs.filter((v) => lower.includes(v)).length;

  if (bulletRatio > 0.1) score += 10;
  else suggestions.push('Use bullet points to highlight achievements');

  if (actionCount >= 5) score += 10;
  else if (actionCount >= 2) {
    score += 5;
    suggestions.push("Use more action verbs (e.g., 'Developed', 'Led', 'Implemented')");
  } else {
    suggestions.push('Start bullet points with strong action verbs');
  }

  const numbers = text.match(/\d+[%$]|\d+\s*(users|clients|projects|team|members|revenue)/gi) || [];
  if (numbers.length >= 3) score += 20;
  else if (numbers.length >= 1) {
    score += 10;
    suggestions.push("Add more quantifiable achievements (e.g., 'Improved by 30%')");
  } else {
    suggestions.push("Include quantifiable results (e.g., 'Served 500+ users')");
  }

  return [Math.min(score, 100), suggestions];
}

function calculateKeywordCoverage(resumeSkills, jdText) {
  if (!jdText || !jdText.trim()) {
    const count = resumeSkills.length;
    if (count >= 15) return [90.0, []];
    if (count >= 10) return [75.0, ['Consider adding more relevant technical skills']];
    if (count >= 5) return [55.0, ['Add more skills — aim for 10+ relevant technologies']];
    return [30.0, ['Your skills section needs more keywords']];
  }
  const jdSkills = extractSkills(jdText);
  if (!jdSkills.length) {
    return [70.0, ['Could not extract keywords from job description']];
  }
  const resumeLower = resumeSkills.map((s) => s.toLowerCase());
  const matched = jdSkills.filter((s) => resumeLower.includes(s.toLowerCase()));
  const coverage = (matched.length / jdSkills.length) * 100;
  const missingDisplay = jdSkills.filter((s) => !resumeLower.includes(s.toLowerCase()));
  const suggestions = missingDisplay.length
    ? [`Missing JD keywords: ${missingDisplay.slice(0, 5).join(', ')}`]
    : [];
  return [Math.min(coverage, 100), suggestions];
}

export function getVerdict(score) {
  if (score >= 70) return 'Strong Match';
  if (score >= 45) return 'Potential Match';
  return 'Low Match';
}

export function analyzeResumeBuffer(buffer, filename, jobDescription = '') {
  const text = extractResumeText(buffer, filename);
  if (!text || text.trim().length < 50) {
    return {
      ats_score: 0.0,
      breakdown: { tfidf_match: 0.0, keyword_coverage: 0.0, formatting: 0.0 },
      suggestions: ['Could not extract text from resume. Please upload a valid PDF or DOCX file.'],
      skills: [],
      missing_keywords: [],
      verdict: 'Low Match',
      sections: {},
      resume_text: text,
      word_count: 0,
      contact_info: {},
    };
  }

  const skills = extractSkills(text);
  const sections = detectSections(text);
  const [formattingScore, formatSuggestions] = calculateFormattingScore(text);
  const tfidfScore = jobDescription && jobDescription.trim()
    ? computeTfidfMatch(text, jobDescription)
    : 70.0;
  const [keywordScore, keywordSuggestions] = calculateKeywordCoverage(skills, jobDescription);
  const atsScore = Number((0.4 * tfidfScore + 0.3 * keywordScore + 0.3 * formattingScore).toFixed(1));
  const missingKeywords = jobDescription && jobDescription.trim()
    ? findMissingKeywords(text, jobDescription)
    : [];

  const allSuggestions = [...formatSuggestions, ...keywordSuggestions];
  if (!sections.summary) allSuggestions.push('Add a professional summary or objective at the top');
  const contactInfo = checkContactInfo(text);
  if (!contactInfo.has_linkedin) allSuggestions.push('Add your LinkedIn profile URL');

  return {
    ats_score: atsScore,
    breakdown: {
      tfidf_match: Number(tfidfScore.toFixed(1)),
      keyword_coverage: Number(keywordScore.toFixed(1)),
      formatting: Number(formattingScore.toFixed(1)),
    },
    suggestions: allSuggestions.slice(0, 10),
    skills,
    missing_keywords: missingKeywords,
    verdict: getVerdict(atsScore),
    sections,
    resume_text: text,
    word_count: text.trim().split(/\s+/).filter(Boolean).length,
    contact_info: contactInfo,
  };
}

export function scoreGrammar(text) {
  const errors = [];
  let score = 85;
  const sentences = text.split(/[.!?]+/).map((s) => s.trim()).filter(Boolean);
  for (const s of sentences) {
    if (s[0] && s[0] === s[0].toLowerCase() && /[a-z]/.test(s[0])) {
      errors.push({ message: 'Sentence should start with capital letter', suggestion: [] });
      score -= 5;
    }
  }
  const wordCount = text.trim().split(/\s+/).filter(Boolean).length;
  if (wordCount < 8) score = Math.min(score, 65);
  return [Math.max(0, Number(score.toFixed(1))), errors.slice(0, 5)];
}

export function scoreFillerWords(text) {
  const fillers = [
    'um', 'uh', 'like', 'you know', 'basically', 'actually', 'literally',
    'sort of', 'kind of', 'i mean', 'right', 'well', 'so basically',
  ];
  const lower = text.toLowerCase();
  const wordCount = Math.max(text.trim().split(/\s+/).filter(Boolean).length, 1);
  let fillerCount = 0;
  const found = [];
  for (const filler of fillers) {
    const escaped = filler.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const matches = lower.match(new RegExp(`\\b${escaped}\\b`, 'g'));
    if (matches && matches.length > 0) {
      fillerCount += matches.length;
      found.push(`'${filler}' (${matches.length}x)`);
    }
  }
  const fillerRate = fillerCount / wordCount;
  const score = Math.max(0, Number((100 - fillerRate * 1000).toFixed(1)));
  return [score, found];
}

export function analyzeInterviewAnswer(answer, questionData) {
  const keyPoints = questionData.key_points || [];
  const expectedConcepts = questionData.expected_concepts || [];
  const answerLower = answer.toLowerCase();

  // Relevance via token overlap + TF-IDF style match against key points
  let relevance = 60.0;
  if (keyPoints.length > 0) {
    const sims = keyPoints.map((kp) => computeTfidfMatch(answer, kp));
    const topSims = sims.sort((a, b) => b - a).slice(0, 3);
    const avg = topSims.reduce((a, b) => a + b, 0) / topSims.length;
    relevance = Math.max(40, Math.min(100, Number((avg * 0.8 + 35).toFixed(1))));
  }

  let completeness = 70.0;
  if (expectedConcepts.length > 0) {
    const covered = expectedConcepts.filter((c) => answerLower.includes(c.toLowerCase())).length;
    completeness = Math.min(100, Number(((covered / expectedConcepts.length) * 100).toFixed(1)));
  }

  const [grammarScore, grammarErrors] = scoreGrammar(answer);
  const [fillerScore, foundFillers] = scoreFillerWords(answer);
  const overall = Number(
    (0.4 * relevance + 0.25 * completeness + 0.2 * grammarScore + 0.15 * fillerScore).toFixed(1)
  );

  const feedback = [];
  if (relevance < 50) {
    feedback.push('Your answer could be more relevant to the question. Try addressing the key points directly.');
  } else if (relevance < 75) {
    feedback.push('Good start, but try to address more of the key aspects of the question.');
  }
  if (completeness < 50) {
    feedback.push('Try to cover more important concepts in your answer.');
  }
  if (grammarScore < 60) {
    feedback.push('Work on grammar and sentence structure for clearer communication.');
  }
  if (fillerScore < 70 && foundFillers.length > 0) {
    feedback.push(`Reduce filler words: ${foundFillers.slice(0, 3).join(', ')}`);
  }
  const wordCount = answer.trim().split(/\s+/).filter(Boolean).length;
  if (wordCount < 30) {
    feedback.push('Your answer is quite brief. Try to elaborate more with examples and details.');
  } else if (wordCount > 300) {
    feedback.push('Your answer is quite long. Try to be more concise while keeping key points.');
  }
  if (feedback.length === 0) {
    feedback.push('Strong answer! Good coverage of key points with clear communication.');
  }

  return {
    relevance: Number(relevance.toFixed(1)),
    completeness: Number(completeness.toFixed(1)),
    grammar: Number(grammarScore.toFixed(1)),
    filler_score: Number(fillerScore.toFixed(1)),
    overall,
    feedback,
    grammar_errors: grammarErrors,
    filler_words: foundFillers,
    word_count: wordCount,
  };
}

export function getAiGdResponse(topicData, participant, turn) {
  const participants = topicData.participants || {};
  const talkingPoints = participants[participant]?.talking_points || [];
  if (!talkingPoints.length) {
    return "That's an interesting perspective. I'd like to add that this topic requires careful consideration from multiple angles.";
  }
  const pointIndex = Math.floor(turn / 2) % talkingPoints.length;
  const baseResponse = talkingPoints[pointIndex];
  const connectors = [
    'Building on that point, ',
    'I see your perspective. However, ',
    "That's a valid point. Additionally, ",
    'I agree partially, but let me add that ',
    "While that's true, we should also consider that ",
  ];
  const connector = connectors[Math.floor(Math.random() * connectors.length)];
  return connector + baseResponse;
}

export function analyzeGdSession(transcript, topicData) {
  const studentTurns = transcript.filter((t) => t.speaker === 'student');
  const studentTexts = studentTurns.map((t) => t.text);
  const allStudentText = studentTexts.join(' ');
  const topicKeywords = topicData.keywords || [];

  let relevance = 50.0;
  if (studentTurns.length && topicKeywords.length) {
    const lower = allStudentText.toLowerCase();
    const matched = topicKeywords.filter((kw) => lower.includes(kw.toLowerCase())).length;
    relevance = Math.min(100, Number(((matched / topicKeywords.length) * 100).toFixed(1)));
    if (relevance < 40 && studentTexts.length > 0) relevance = 55.0;
  }

  const totalTurns = transcript.length;
  let initiative = 0;
  if (totalTurns > 0) {
    const rate = studentTurns.length / totalTurns;
    if (rate >= 0.3 && rate <= 0.5) initiative = 100;
    else if ((rate >= 0.2 && rate < 0.3) || (rate > 0.5 && rate <= 0.6)) initiative = 80;
    else if (rate < 0.2) initiative = 40;
    else initiative = 60;
  }

  const engScores = [];
  for (let i = 1; i < transcript.length; i++) {
    if (transcript[i].speaker === 'student') {
      const prev = transcript[i - 1]?.text || '';
      const sim = computeTfidfMatch(transcript[i].text, prev);
      engScores.push(Math.max(55, Math.min(100, sim * 0.7 + 45)));
    }
  }
  const engagement = engScores.length
    ? Number((engScores.reduce((a, b) => a + b, 0) / engScores.length).toFixed(1))
    : 60.0;

  let fluency = 50.0;
  if (allStudentText.trim()) {
    const [grammar] = scoreGrammar(allStudentText);
    const [filler] = scoreFillerWords(allStudentText);
    fluency = Number(((grammar + filler) / 2).toFixed(1));
  }

  const overall = Number(
    (0.35 * relevance + 0.25 * initiative + 0.2 * engagement + 0.2 * fluency).toFixed(1)
  );

  const feedback = [];
  if (relevance < 60) feedback.push('Try to stay more focused on the discussion topic.');
  if (initiative < 50) feedback.push('Participate more actively — aim to contribute to 30-50% of turns.');
  if (engagement < 60) feedback.push('Build on what other participants say rather than introducing unrelated points.');
  if (fluency < 60) feedback.push('Work on expressing your ideas more clearly and concisely.');
  if (!feedback.length) {
    feedback.push('Great discussion performance! You maintained relevance and engaged well with other participants.');
  }

  return {
    relevance: Number(relevance.toFixed(1)),
    initiative: Number(initiative.toFixed(1)),
    engagement: Number(engagement.toFixed(1)),
    fluency: Number(fluency.toFixed(1)),
    overall,
    feedback,
    student_turns_count: studentTurns.length,
    total_turns: totalTurns,
    word_count: allStudentText.trim() ? allStudentText.trim().split(/\s+/).length : 0,
  };
}
