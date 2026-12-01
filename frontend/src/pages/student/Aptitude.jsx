import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  Check,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Flag,
  GraduationCap,
  LoaderCircle,
  Search,
  ShieldAlert,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import client from '../../api/client';
import { useAuth } from '../../hooks/useAuth';

const SUBJECT_STYLES = {
  quantitative: 'bg-primary-light text-primary-dark',
  logical: 'bg-secondary-50 text-secondary',
  verbal: 'bg-success-light text-success-dark',
  'data-interpretation': 'bg-warning-light text-warning-dark',
};

const TABS = [
  { id: 'concepts', label: 'Concepts' },
  { id: 'formulas', label: 'Formulas' },
  { id: 'shortcuts', label: 'Shortcuts' },
  { id: 'examples', label: 'Solved examples' },
  { id: 'revision', label: 'Revision' },
];

const EMPTY_SUBJECTS = [];
const storageKeyFor = (userId) => `aptitude-active-session-${userId || 'guest'}`;

const createLearningSession = ({ mode, subjectId, topicId, questions, minutes }) => {
  const durationSeconds = mode === 'test' ? Math.max(1, minutes) * 60 : 0;
  const now = Date.now();
  return {
    submission_token: crypto.randomUUID(),
    mode,
    subject_id: subjectId,
    topic_id: topicId,
    questions,
    answers: {},
    marked_for_review: [],
    current_index: 0,
    start_time: now,
    expires_at: durationSeconds ? now + durationSeconds * 1000 : null,
    duration_seconds: durationSeconds,
  };
};

const readStoredSession = (key) => {
  try {
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : null;
  } catch {
    localStorage.removeItem(key);
    return null;
  }
};

const Aptitude = () => {
  const { user } = useAuth();
  const storageKey = storageKeyFor(user?.id);
  const [dashboard, setDashboard] = useState(null);
  const [bookmarks, setBookmarks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [activeTopicId, setActiveTopicId] = useState(null);
  const [topicPage, setTopicPage] = useState(null);
  const [topicLoading, setTopicLoading] = useState(false);
  const [topicError, setTopicError] = useState('');
  const [activeTab, setActiveTab] = useState('concepts');
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [difficultyFilter, setDifficultyFilter] = useState('all');
  const [showBookmarks, setShowBookmarks] = useState(false);
  const [session, setSession] = useState(() => readStoredSession(storageKey));
  const [timeLeft, setTimeLeft] = useState(0);
  const [result, setResult] = useState(null);
  const [sessionError, setSessionError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [testConfig, setTestConfig] = useState({
    subject_id: 'quantitative',
    topic_id: '',
    difficulty: 'all',
    count: 10,
    minutes: 15,
    exam: 'general-placement',
  });
  const submittedRef = useRef(false);
  const sessionRef = useRef(session);

  const refreshDashboard = useCallback(async () => {
    const [progressResponse, bookmarksResponse] = await Promise.all([
      client.get('/aptitude/learning/catalog'),
      client.get('/aptitude/learning/bookmarks'),
    ]);
    setDashboard(progressResponse.data);
    setBookmarks(bookmarksResponse.data);
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        await refreshDashboard();
        if (active) setPageError('');
      } catch (error) {
        if (active) {
          setPageError(error.response?.data?.detail || 'Could not load aptitude learning data.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [refreshDashboard]);

  useEffect(() => {
    if (session) {
      localStorage.setItem(storageKey, JSON.stringify(session));
    } else {
      localStorage.removeItem(storageKey);
    }
  }, [session, storageKey]);

  useEffect(() => {
    if (!activeTopicId || !topicPage || session || result) return undefined;
    let pendingSeconds = 0;
    let lastObservedAt = Date.now();
    const flushStudyTime = () => {
      const durationSeconds = Math.min(300, Math.floor(pendingSeconds));
      if (!durationSeconds) return;
      pendingSeconds -= durationSeconds;
      client.post('/aptitude/learning/study-time', {
        submission_token: crypto.randomUUID(),
        topic_id: activeTopicId,
        duration_seconds: durationSeconds,
      }).catch((error) => {
        pendingSeconds += durationSeconds;
        console.error('Could not save aptitude study time', error);
      });
    };
    const intervalId = window.setInterval(() => {
      const now = Date.now();
      if (!document.hidden) pendingSeconds += Math.min(30, (now - lastObservedAt) / 1000);
      lastObservedAt = now;
      if (pendingSeconds >= 30) flushStudyTime();
    }, 15000);
    return () => {
      window.clearInterval(intervalId);
      if (!document.hidden) pendingSeconds += Math.min(15, (Date.now() - lastObservedAt) / 1000);
      flushStudyTime();
    };
  }, [activeTopicId, result, session, topicPage]);

  useEffect(() => {
    if (session?.mode !== 'test' || result) return undefined;
    const updateTimeLeft = () => {
      const current = sessionRef.current;
      if (current?.expires_at) {
        setTimeLeft(Math.max(0, Math.ceil((current.expires_at - Date.now()) / 1000)));
      }
    };
    updateTimeLeft();
    const timerId = window.setInterval(() => {
      updateTimeLeft();
    }, 1000);
    return () => window.clearInterval(timerId);
  }, [session?.mode, session?.submission_token, result]);

  const subjects = dashboard?.subjects ?? EMPTY_SUBJECTS;
  const topics = useMemo(
    () => subjects.flatMap((subject) => subject.topics.map((topic) => ({
      ...topic,
      subject_name: subject.name,
    }))),
    [subjects],
  );
  const topicProgress = useMemo(
    () => new Map((dashboard?.topic_progress || []).map((progress) => [progress.topic_id, progress])),
    [dashboard?.topic_progress],
  );

  const filteredTopics = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase();
    return topics.filter((topic) => {
      const matchesSearch = !normalizedSearch
        || topic.name.toLocaleLowerCase().includes(normalizedSearch)
        || topic.description.toLocaleLowerCase().includes(normalizedSearch)
        || topic.subtopics.some((subtopic) => subtopic.toLocaleLowerCase().includes(normalizedSearch));
      const matchesSubject = subjectFilter === 'all' || topic.subject_id === subjectFilter;
      const matchesDifficulty = difficultyFilter === 'all'
        || topic.difficulty === difficultyFilter
        || topic.difficulty === 'mixed' && difficultyFilter !== '—';
      return matchesSearch && matchesSubject && matchesDifficulty;
    });
  }, [difficultyFilter, search, subjectFilter, topics]);

  const openTopic = async (topicId) => {
    setActiveTopicId(topicId);
    setTopicPage(null);
    setTopicError('');
    setActiveTab('concepts');
    setShowBookmarks(false);
    setTopicLoading(true);
    try {
      const response = await client.get(`/aptitude/learning/topics/${topicId}`);
      setTopicPage(response.data);
    } catch (error) {
      setTopicError(error.response?.data?.detail || 'Could not load this topic.');
    } finally {
      setTopicLoading(false);
    }
  };

  const startSession = async ({
    mode,
    subjectId,
    topicId = null,
    difficulty = 'all',
    count = 10,
    minutes = 15,
    exam = 'general-placement',
    questionIds,
  }) => {
    setSessionError('');
    setResult(null);
    setSubmitting(false);
    submittedRef.current = false;
    try {
      const params = new URLSearchParams({
        subject_id: subjectId,
        mode,
        count: String(count),
      });
      if (topicId) params.set('topic_id', topicId);
      if (difficulty !== 'all') params.set('difficulty', difficulty);
      if (exam) params.set('exam', exam);
      questionIds?.forEach((questionId) => params.append('question_ids', questionId));
      const response = await client.get(`/aptitude/learning/questions?${params.toString()}`);
      if (!response.data.length) {
        setSessionError('There are no questions for this selection yet. Try another topic or filter.');
        return;
      }
      const nextSession = createLearningSession({
        mode,
        subjectId,
        topicId,
        questions: response.data,
        minutes,
      });
      setSession(nextSession);
      sessionRef.current = nextSession;
      setTimeLeft(nextSession.duration_seconds);
      setActiveTopicId(topicId);
    } catch (error) {
      setSessionError(error.response?.data?.detail || 'Could not start this practice session.');
    }
  };

  const submitSession = useCallback(async (expired = false) => {
    const current = sessionRef.current;
    if (!current || submittedRef.current) return;
    submittedRef.current = true;
    setSubmitting(true);
    setSessionError('');
    try {
      const response = await client.post('/aptitude/learning/attempts', {
        submission_token: current.submission_token,
        subject_id: current.subject_id,
        topic_id: current.topic_id,
        mode: current.mode,
        question_ids: current.questions.map((question) => question.id),
        answers: current.answers,
        time_taken_seconds: Math.min(
          14400,
          Math.max(0, Math.floor((Date.now() - current.start_time) / 1000)),
        ),
      });
      setResult({ ...response.data, expired });
      setSession(null);
      sessionRef.current = null;
      setShowBookmarks(false);
      await refreshDashboard();
    } catch (error) {
      submittedRef.current = false;
      setSessionError(error.response?.data?.detail || 'Could not submit the attempt. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }, [refreshDashboard]);

  useEffect(() => {
    if (
      session?.mode === 'test'
      && session.expires_at
      && Date.now() >= session.expires_at
      && !result
      && !submitting
    ) {
      submitSession(true);
    }
  }, [result, session?.expires_at, session?.mode, session?.submission_token, submitSession, submitting, timeLeft]);

  const setSessionValue = (updater) => {
    setSession((current) => {
      if (!current) return current;
      const next = typeof updater === 'function' ? updater(current) : { ...current, ...updater };
      sessionRef.current = next;
      return next;
    });
  };

  const toggleReview = (questionId) => {
    setSessionValue((current) => ({
      ...current,
      marked_for_review: current.marked_for_review.includes(questionId)
        ? current.marked_for_review.filter((id) => id !== questionId)
        : [...current.marked_for_review, questionId],
    }));
  };

  const toggleBookmark = async (question) => {
    const isBookmarked = bookmarks.some((bookmark) => bookmark.id === question.id);
    try {
      if (isBookmarked) {
        await client.delete(`/aptitude/learning/bookmarks/${encodeURIComponent(question.id)}`);
        setBookmarks((current) => current.filter((bookmark) => bookmark.id !== question.id));
      } else {
        await client.post('/aptitude/learning/bookmarks', { question_id: question.id });
        setBookmarks((current) => [...current, question]);
      }
    } catch (error) {
      setSessionError(error.response?.data?.detail || 'Could not update this bookmark.');
    }
  };

  const closeSession = () => {
    if (window.confirm('Leave this session? Your unsaved answers will be discarded.')) {
      setSession(null);
      sessionRef.current = null;
      setTimeLeft(0);
      setSessionError('');
      submittedRef.current = false;
    }
  };

  const retryIncorrect = () => {
    if (!result) return;
    const incorrectIds = result.review.filter((item) => !item.is_correct).map((item) => item.id);
    if (!incorrectIds.length) return;
    startSession({
      mode: 'practice',
      subjectId: result.subject_id,
      topicId: result.topic_id,
      count: incorrectIds.length,
      questionIds: incorrectIds,
    });
  };

  const backToDashboard = () => {
    setActiveTopicId(null);
    setTopicPage(null);
    setResult(null);
    setShowBookmarks(false);
    setSessionError('');
  };

  const formatTime = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

  if (loading) {
    return <div className="animate-pulse-soft" role="status">Loading aptitude learning dashboard...</div>;
  }

  if (pageError && !dashboard) {
    return (
      <div className="card text-red-700 flex items-start gap-3" role="alert">
        <ShieldAlert size={20} />
        <div><h2 className="font-bold">Unable to load aptitude preparation</h2><p className="text-sm mt-1">{pageError}</p></div>
      </div>
    );
  }

  if (session) {
    const question = session.questions[session.current_index];
    const selectedAnswer = session.answers[question.id] || '';
    const answered = Boolean(selectedAnswer);
    const selectedIsCorrect = session.mode === 'practice'
      && answered
      && selectedAnswer.trim().toLocaleLowerCase() === question.correct_answer?.trim().toLocaleLowerCase();
    return (
      <div className="space-y-5 max-w-4xl mx-auto">
        <div className="card flex flex-wrap items-center justify-between gap-3">
          <div>
            <button type="button" onClick={closeSession} className="text-sm text-primary inline-flex items-center gap-1">
              <ArrowLeft size={15} /> Leave session
            </button>
            <h1 className="text-xl font-bold text-ink mt-2">
              {session.mode === 'test' ? 'Timed test' : 'Practice'} · {session.topic_id?.split('-').slice(1).join(' ') || session.subject_id}
            </h1>
            <p className="text-sm text-ink/60">
              Question {session.current_index + 1} of {session.questions.length}
            </p>
          </div>
          {session.mode === 'test' && (
            <div className={`inline-flex items-center gap-2 font-mono font-bold ${timeLeft <= 60 ? 'text-red-600' : 'text-primary'}`} role="timer" aria-live="off">
              <Clock3 size={18} /> {formatTime(timeLeft)}
            </div>
          )}
          {session.mode === 'practice' && <span className="badge bg-primary-50 text-primary">Practice mode · instant feedback</span>}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_220px] gap-5">
          <section className="card space-y-5" aria-labelledby="aptitude-question">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-wide text-ink/50">{question.subtopic} · {question.difficulty}</p>
                <h2 id="aptitude-question" className="text-lg font-semibold leading-7 text-ink mt-2">{question.question}</h2>
              </div>
              <button
                type="button"
                onClick={() => toggleBookmark(question)}
                aria-label={bookmarks.some((item) => item.id === question.id) ? 'Remove bookmark' : 'Bookmark question'}
                aria-pressed={bookmarks.some((item) => item.id === question.id)}
                className={`p-2 rounded-lg border ${bookmarks.some((item) => item.id === question.id) ? 'text-primary border-primary' : 'text-ink/60 border-border'}`}
              >
                <Bookmark size={18} fill={bookmarks.some((item) => item.id === question.id) ? 'currentColor' : 'none'} />
              </button>
            </div>

            {question.options?.length ? (
              <div className="space-y-2">
                {question.options.map((option, index) => {
                  const isSelected = selectedAnswer === option;
                  const isCorrect = session.mode === 'practice' && option === question.correct_answer;
                  return (
                    <label
                      key={`${question.id}-${index}`}
                      className={`flex items-center gap-3 p-3 border rounded-lg cursor-pointer transition-colors ${
                        isSelected ? 'border-primary bg-primary-50' : 'border-border hover:bg-surface-secondary'
                      } ${session.mode === 'practice' && isCorrect && answered ? 'border-success bg-success/5' : ''}`}
                    >
                      <input
                        type="radio"
                        name={`question-${question.id}`}
                        value={option}
                        checked={isSelected}
                        onChange={() => setSessionValue((current) => ({
                          ...current,
                          answers: { ...current.answers, [question.id]: option },
                        }))}
                        className="accent-primary"
                      />
                      <span className="text-sm text-ink">{option}</span>
                      {session.mode === 'practice' && answered && isCorrect && <Check size={16} className="ml-auto text-success" />}
                    </label>
                  );
                })}
              </div>
            ) : (
              <label className="block">
                <span className="text-sm font-medium text-ink">Your answer</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={selectedAnswer}
                  onChange={(event) => setSessionValue((current) => ({
                    ...current,
                    answers: { ...current.answers, [question.id]: event.target.value },
                  }))}
                  className="mt-2 w-full rounded-lg border border-border bg-surface text-ink p-3"
                  aria-label="Enter your answer"
                />
              </label>
            )}

            {session.mode === 'practice' && answered && (
              <div className={`rounded-lg p-4 text-sm ${selectedIsCorrect ? 'bg-success-light text-success-dark' : 'bg-warning-light text-warning-dark'}`} aria-live="polite">
                <p className="font-bold">{selectedIsCorrect ? 'Correct!' : `Review the solution. Correct answer: ${question.correct_answer}`}</p>
                <p className="mt-2">{question.explanation}</p>
              </div>
            )}

            {sessionError && <p className="text-sm text-alert" role="alert">{sessionError}</p>}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <button
                type="button"
                onClick={() => setSessionValue((current) => ({
                  ...current,
                  answers: Object.fromEntries(Object.entries(current.answers).filter(([id]) => id !== question.id)),
                }))}
                disabled={!answered}
                className="text-sm text-ink/70 disabled:opacity-40"
              >
                Clear answer
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => toggleReview(question.id)}
                  aria-pressed={session.marked_for_review.includes(question.id)}
                  className="btn btn-sm bg-surface-secondary text-ink inline-flex items-center gap-1"
                >
                  <Flag size={15} /> {session.marked_for_review.includes(question.id) ? 'Marked' : 'Mark for review'}
                </button>
                {session.current_index > 0 && (
                  <button type="button" onClick={() => setSessionValue((current) => ({ ...current, current_index: current.current_index - 1 }))} className="btn btn-sm bg-surface-secondary text-ink">
                    <ChevronLeft size={16} /> Previous
                  </button>
                )}
                {session.current_index < session.questions.length - 1 ? (
                  <button type="button" onClick={() => setSessionValue((current) => ({ ...current, current_index: current.current_index + 1 }))} className="btn btn-primary btn-sm">
                    Next <ChevronRight size={16} />
                  </button>
                ) : (
                  <button type="button" onClick={() => submitSession(false)} disabled={submitting} className="btn btn-primary btn-sm">
                    {submitting ? <LoaderCircle size={16} className="animate-spin" /> : <CheckCircle size={16} />}
                    Submit {session.mode === 'test' ? 'test' : 'practice'}
                  </button>
                )}
              </div>
            </div>
          </section>

          <aside className="card h-fit" aria-label="Question palette">
            <h2 className="font-bold text-ink">Question palette</h2>
            <div className="grid grid-cols-5 gap-2 mt-3">
              {session.questions.map((item, index) => {
                const isAnswered = Boolean(session.answers[item.id]);
                const isMarked = session.marked_for_review.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSessionValue((current) => ({ ...current, current_index: index }))}
                    aria-label={`Question ${index + 1}${isAnswered ? ', answered' : ', unanswered'}${isMarked ? ', marked for review' : ''}`}
                    aria-current={index === session.current_index ? 'step' : undefined}
                    className={`h-9 rounded-md text-sm border ${
                      index === session.current_index ? 'border-primary ring-2 ring-primary/20' : 'border-border'
                    } ${isMarked ? 'bg-warning-light text-warning-dark' : isAnswered ? 'bg-success-light text-success-dark' : 'bg-surface-secondary text-ink/60'}`}
                  >
                    {index + 1}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-ink/60 mt-3">Green: answered · Amber: marked for review</p>
            <button type="button" onClick={() => submitSession(false)} disabled={submitting} className="btn btn-primary btn-sm w-full mt-4">
              {submitting ? 'Submitting…' : 'Submit session'}
            </button>
          </aside>
        </div>
      </div>
    );
  }

  if (result) {
    return (
      <section className="space-y-5 max-w-4xl mx-auto">
        <div className="card flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-ink">Session review</h1>
            <p className="text-sm text-ink/60 mt-1">{result.expired ? 'Time expired and the test was submitted.' : 'Your attempt is saved to your learning history.'}</p>
          </div>
          <div className="text-right">
            <p className="text-3xl font-black text-primary">{result.score}/{result.total}</p>
            <p className="text-sm text-ink/60">{result.accuracy}% accuracy · {formatTime(result.time_taken_seconds)}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={retryIncorrect} disabled={!result.review.some((item) => !item.is_correct)} className="btn btn-primary btn-sm">
            Retry incorrect questions
          </button>
          <button type="button" onClick={backToDashboard} className="btn btn-sm bg-surface-secondary text-ink">Back to dashboard</button>
        </div>
        <div className="space-y-3">
          {result.review.map((item, index) => (
            <article key={item.id} className={`card border-l-4 ${item.is_correct ? 'border-l-success' : 'border-l-alert'}`}>
              <div className="flex items-start gap-3">
                {item.is_correct ? <CheckCircle className="text-success shrink-0" size={19} /> : <X className="text-alert shrink-0" size={19} />}
                <div>
                  <p className="text-xs text-ink/50">Question {index + 1} · {item.difficulty} · {item.subtopic}</p>
                  <h2 className="font-semibold text-ink mt-1">{item.question}</h2>
                  <p className="text-sm mt-2">Your answer: <strong>{item.selected_answer || 'Not answered'}</strong></p>
                  <p className="text-sm">Correct answer: <strong>{item.correct_answer}</strong></p>
                  <p className="text-sm text-ink/70 mt-2">{item.explanation}</p>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    );
  }

  if (showBookmarks) {
    return (
      <section className="space-y-5">
        <button type="button" onClick={backToDashboard} className="text-sm text-primary inline-flex items-center gap-1">
          <ArrowLeft size={16} /> Back to topics
        </button>
        <h1 className="text-2xl font-bold text-ink">Bookmarked questions</h1>
        {bookmarks.length ? (
          <div className="space-y-3">
            {bookmarks.map((question) => (
              <article key={question.id} className="card">
                <p className="text-xs uppercase text-ink/50">{question.subject_id} · {question.subtopic}</p>
                <h2 className="font-semibold text-ink mt-2">{question.question}</h2>
                <div className="flex gap-2 mt-4">
                  <button
                    type="button"
                    onClick={() => startSession({
                      mode: 'practice',
                      subjectId: question.subject_id,
                      topicId: question.topic_id,
                      questionIds: [question.id],
                      count: 1,
                    })}
                    className="btn btn-primary btn-sm"
                  >
                    Practice question
                  </button>
                  <button type="button" onClick={() => toggleBookmark(question)} className="btn bg-surface-secondary text-ink btn-sm">
                    Remove bookmark
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : <p className="card text-ink/60">You have not bookmarked any questions yet.</p>}
      </section>
    );
  }

  if (activeTopicId) {
    const topic = topicPage?.topic;
    const lesson = topicPage?.lesson;
    const progress = topicPage?.progress || topicProgress.get(activeTopicId);
    const examples = lesson?.solved_examples || [];
    return (
      <section className="space-y-5 max-w-5xl mx-auto">
        <button type="button" onClick={backToDashboard} className="text-sm text-primary inline-flex items-center gap-1">
          <ArrowLeft size={16} /> All topics
        </button>
        {topicLoading ? (
          <div className="card flex items-center gap-2 text-ink/60" role="status"><LoaderCircle className="animate-spin" size={18} /> Loading topic lesson…</div>
        ) : topicError ? (
          <div className="card text-alert" role="alert">{topicError}</div>
        ) : topic && lesson ? (
          <>
            <header className="card flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-wider text-primary font-bold">{topic.subject_id.replaceAll('-', ' ')}</p>
                <h1 className="text-2xl font-bold text-ink mt-1">{topic.name}</h1>
                <p className="text-sm text-ink/60 mt-2">{topic.description}</p>
                <p className="text-xs text-ink/50 mt-2">{topic.subtopics.join(' · ')}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => startSession({ mode: 'practice', subjectId: topic.subject_id, topicId: topic.id, count: 20 })}
                  disabled={!topic.question_count}
                  className="btn btn-primary btn-sm"
                >
                  Practice ({topic.question_count})
                </button>
                <button
                  type="button"
                  onClick={() => startSession({
                    mode: 'test',
                    subjectId: topic.subject_id,
                    topicId: topic.id,
                    count: Math.min(20, Math.max(1, topic.question_count)),
                    minutes: Math.max(1, topic.question_count),
                  })}
                  disabled={!topic.question_count}
                  className="btn btn-sm bg-surface-secondary text-ink"
                >
                  <Clock3 size={15} /> Topic test
                </button>
              </div>
            </header>

            {progress && progress.questions_attempted > 0 && (
              <div className="card flex flex-wrap gap-x-8 gap-y-2 text-sm text-ink/70">
                <span>Progress: <strong>{progress.status.replace('_', ' ')}</strong></span>
                <span>Questions: <strong>{progress.questions_attempted}</strong></span>
                <span>Accuracy: <strong>{progress.accuracy}%</strong></span>
                <span>Practice time: <strong>{Math.round(progress.time_spent_seconds / 60)} min</strong></span>
              </div>
            )}

            {!topic.question_count && (
              <p className="card text-sm text-warning-dark bg-warning-light" role="status">
                The learning outline is available; this topic does not have questions in the current bank yet. No question count is estimated or invented.
              </p>
            )}

            <div className="border-b border-border overflow-x-auto">
              <div className="flex gap-1 min-w-max" role="tablist" aria-label="Topic learning sections">
                {TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-4 py-3 text-sm font-medium border-b-2 ${activeTab === tab.id ? 'border-primary text-primary' : 'border-transparent text-ink/60 hover:text-ink'}`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="card" role="tabpanel">
              {activeTab === 'concepts' && (
                <div className="space-y-4">
                  <h2 className="text-lg font-bold text-ink">Core concepts</h2>
                  {lesson.concepts.map((concept, index) => <p key={concept} className="text-sm leading-6 text-ink/80"><strong>{index + 1}.</strong> {concept}</p>)}
                  {lesson.content_status !== 'curated' && (
                    <p className="rounded-lg bg-warning-light p-3 text-sm text-warning-dark">
                      This topic has a starter learning outline. Topic-specific lessons and verified question explanations will improve as the question bank is expanded.
                    </p>
                  )}
                  <h3 className="font-bold text-ink pt-2">Subtopics</h3>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 list-disc pl-5 text-sm text-ink/70">
                    {topic.subtopics.map((subtopic) => <li key={subtopic}>{subtopic}</li>)}
                  </ul>
                </div>
              )}
              {activeTab === 'formulas' && (
                <div className="space-y-3">
                  <h2 className="text-lg font-bold text-ink">Important formulas and rules</h2>
                  {lesson.formulas.length ? lesson.formulas.map((formula) => (
                    <div key={formula.name} className="rounded-lg border border-border p-4">
                      <p className="font-semibold text-ink">{formula.name}</p>
                      <p className="font-mono text-primary mt-2 break-words">{formula.expression}</p>
                    </div>
                  )) : <p className="text-sm text-ink/60">This topic is mainly based on rules and patterns rather than one universal formula.</p>}
                </div>
              )}
              {activeTab === 'shortcuts' && (
                <div className="space-y-3">
                  <h2 className="text-lg font-bold text-ink">Shortcuts and exam strategies</h2>
                  {lesson.shortcuts.map((shortcut) => <p key={shortcut} className="rounded-lg bg-surface-secondary p-4 text-sm text-ink/80">{shortcut}</p>)}
                  <p className="text-xs text-ink/50">Verify a shortcut against the question’s assumptions before applying it.</p>
                </div>
              )}
              {activeTab === 'examples' && (
                <div className="space-y-4">
                  <h2 className="text-lg font-bold text-ink">Solved examples</h2>
                  {examples.length ? examples.map((example, index) => (
                    <article key={`${example.question}-${index}`} className="rounded-lg border border-border p-4">
                      <p className="text-xs uppercase text-ink/50">Original practice example {index + 1}</p>
                      <p className="font-medium text-ink mt-2">{example.question}</p>
                      <p className="text-sm text-success-dark mt-3"><strong>Answer:</strong> {example.answer}</p>
                      {example.steps.map((step) => <p key={step} className="text-sm leading-6 text-ink/70 mt-2">{step}</p>)}
                      <p className="text-xs text-ink/40 mt-3">{example.provenance}</p>
                    </article>
                  )) : <p className="text-sm text-ink/60">No solved questions have been added to this topic yet.</p>}
                </div>
              )}
              {activeTab === 'revision' && (
                <div className="space-y-3">
                  <h2 className="text-lg font-bold text-ink">Quick revision</h2>
                  {lesson.revision.map((item) => <p key={item} className="flex gap-2 text-sm text-ink/80"><CheckCircle size={17} className="shrink-0 text-primary" /> {item}</p>)}
                </div>
              )}
            </div>
          </>
        ) : null}
      </section>
    );
  }

  const activeSubject = subjects.find((subject) => subject.id === testConfig.subject_id);
  const configTopics = activeSubject?.topics || [];
  return (
    <div className="space-y-7 animate-fade-in">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink tracking-tight flex items-center gap-2">
            <GraduationCap className="text-primary" /> Aptitude Preparation
          </h1>
          <p className="text-sm text-ink/60 mt-1">Learn by topic, practice with feedback, and track your placement preparation.</p>
        </div>
        <button type="button" onClick={() => setShowBookmarks(true)} className="btn bg-surface border border-border text-ink btn-sm inline-flex items-center gap-2">
          <Bookmark size={16} /> Bookmarks ({bookmarks.length})
        </button>
      </header>

      {pageError && <p className="text-sm text-alert" role="alert">{pageError}</p>}

      <section className="grid grid-cols-2 xl:grid-cols-5 gap-3" aria-label="Learning statistics">
        {[
          ['Subjects', subjects.length],
          ['Topics', dashboard?.total_topics || 0],
          ['Question bank', dashboard?.total_questions || 0],
          ['Topics completed', dashboard?.completed_topics || 0],
          ['Overall accuracy', `${dashboard?.accuracy || 0}%`],
          ['Learning time', `${Math.floor((dashboard?.study_time_seconds || 0) / 60)} min`],
        ].map(([label, value]) => (
          <div key={label} className="card p-4">
            <p className="text-xs text-ink/50">{label}</p>
            <p className="text-2xl font-bold text-ink mt-1">{value}</p>
          </div>
        ))}
      </section>

      <section className="grid grid-cols-1 xl:grid-cols-[1.4fr_1fr] gap-5">
        <div className="space-y-3">
          <div>
            <h2 className="text-lg font-bold text-ink">Choose a subject</h2>
            <p className="text-xs text-ink/55">Topic and question totals come from the catalog and question bank.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {subjects.map((subject) => {
              const style = SUBJECT_STYLES[subject.id] || 'bg-primary-50 text-primary';
              const completedCount = subject.topics.filter((topic) => topicProgress.get(topic.id)?.status === 'completed').length;
              return (
                <button
                  key={subject.id}
                  type="button"
                  onClick={() => setSubjectFilter(subject.id)}
                  className={`card text-left transition-colors hover:border-primary/40 ${subjectFilter === subject.id ? 'border-primary ring-1 ring-primary/20' : ''}`}
                >
                  <span className={`inline-flex p-2 rounded-lg ${style}`}><BookOpen size={19} /></span>
                  <h3 className="font-bold text-ink mt-3">{subject.name}</h3>
                  <p className="text-xs text-ink/60 mt-1">{subject.description}</p>
                  <div className="flex justify-between gap-2 text-xs text-ink/50 mt-3">
                    <span>{subject.topics.length} topics</span>
                    <span>{subject.topics.reduce((sum, topic) => sum + topic.question_count, 0)} questions</span>
                  </div>
                  <p className="text-xs text-primary mt-2">{completedCount} topics completed</p>
                </button>
              );
            })}
          </div>
        </div>

        <section className="card space-y-4" aria-labelledby="mock-test-heading">
          <div>
            <h2 id="mock-test-heading" className="text-lg font-bold text-ink flex items-center gap-2"><Target size={19} className="text-primary" /> Configure a test</h2>
            <p className="text-xs text-ink/55 mt-1">Question count and duration are configurable, not company exam claims.</p>
          </div>
          <label className="block text-sm">
            <span className="font-medium text-ink">Subject</span>
            <select
              value={testConfig.subject_id}
              onChange={(event) => setTestConfig((current) => ({ ...current, subject_id: event.target.value, topic_id: '' }))}
              className="mt-1 w-full rounded-lg border border-border bg-surface text-ink p-2.5"
            >
              {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
            </select>
          </label>
          <label className="block text-sm">
            <span className="font-medium text-ink">Topic (optional)</span>
            <select value={testConfig.topic_id} onChange={(event) => setTestConfig((current) => ({ ...current, topic_id: event.target.value }))} className="mt-1 w-full rounded-lg border border-border bg-surface text-ink p-2.5">
              <option value="">All topics in subject</option>
              {configTopics.map((topic) => <option key={topic.id} value={topic.id}>{topic.name} ({topic.question_count})</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm">
              <span className="font-medium text-ink">Difficulty</span>
              <select value={testConfig.difficulty} onChange={(event) => setTestConfig((current) => ({ ...current, difficulty: event.target.value }))} className="mt-1 w-full rounded-lg border border-border bg-surface text-ink p-2.5">
                <option value="all">All levels</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option>
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-ink">Company filter</span>
              <select value={testConfig.exam} onChange={(event) => setTestConfig((current) => ({ ...current, exam: event.target.value }))} className="mt-1 w-full rounded-lg border border-border bg-surface text-ink p-2.5">
                <option value="general-placement">General placement</option><option value="tcs-nqt">TCS NQT</option><option value="infosys">Infosys</option><option value="wipro">Wipro</option><option value="accenture">Accenture</option><option value="other-service-based">Other service-based</option>
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-ink">Questions (max 50)</span>
              <input type="number" min="1" max="50" value={testConfig.count} onChange={(event) => setTestConfig((current) => ({ ...current, count: Math.min(50, Math.max(1, Number(event.target.value) || 1)) }))} className="mt-1 w-full rounded-lg border border-border bg-surface text-ink p-2.5" />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-ink">Minutes</span>
              <input type="number" min="1" max="240" value={testConfig.minutes} onChange={(event) => setTestConfig((current) => ({ ...current, minutes: Math.min(240, Math.max(1, Number(event.target.value) || 1)) }))} className="mt-1 w-full rounded-lg border border-border bg-surface text-ink p-2.5" />
            </label>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <button type="button" onClick={() => startSession({
              mode: 'practice',
              subjectId: testConfig.subject_id,
              topicId: testConfig.topic_id || null,
              difficulty: testConfig.difficulty,
              count: testConfig.count,
              exam: testConfig.exam,
            })} className="btn bg-surface-secondary text-ink btn-sm">Practice</button>
            <button type="button" onClick={() => startSession({
              mode: 'test',
              subjectId: testConfig.subject_id,
              topicId: testConfig.topic_id || null,
              difficulty: testConfig.difficulty,
              count: testConfig.count,
              minutes: testConfig.minutes,
              exam: testConfig.exam,
            })} className="btn btn-primary btn-sm">Start timed test</button>
          </div>
          {sessionError && <p className="text-xs text-alert" role="alert">{sessionError}</p>}
        </section>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="card">
          <h2 className="font-bold text-ink flex items-center gap-2"><Sparkles size={17} className="text-primary" /> Recommended next</h2>
          <div className="space-y-3 mt-3">
            {(dashboard?.recommendations || []).slice(0, 3).map((recommendation, index) => (
              <div key={`${recommendation.topic_id || 'starter'}-${index}`} className="rounded-lg bg-surface-secondary p-3">
                {recommendation.topic_id ? (
                  <button type="button" onClick={() => openTopic(recommendation.topic_id)} className="text-sm font-semibold text-primary text-left">
                    {recommendation.topic_name}
                  </button>
                ) : <p className="text-sm font-medium text-ink">Build your first performance signal</p>}
                <p className="text-xs text-ink/60 mt-1">{recommendation.recommendation}</p>
              </div>
            ))}
          </div>
          {(dashboard?.weak_topics || []).length === 0 && (
            <p className="text-xs text-ink/50 mt-3">Weak topics appear only after at least five questions have been attempted in a topic.</p>
          )}
        </div>
        <div className="card">
          <h2 className="font-bold text-ink">Recent practice</h2>
          {dashboard?.recent_attempts?.length ? (
            <div className="divide-y divide-border mt-2">
              {dashboard.recent_attempts.slice(0, 5).map((attempt) => {
                const attemptTopic = topicProgress.get(attempt.topic_id);
                return (
                  <div key={attempt.id} className="py-2 flex items-center justify-between gap-3 text-sm">
                    <div>
                      <p className="font-medium text-ink">{attemptTopic?.topic_name || attempt.subject_id}</p>
                      <p className="text-xs text-ink/50">{attempt.mode} · {attempt.total} questions</p>
                    </div>
                    <p className="font-semibold text-primary">{attempt.accuracy}%</p>
                  </div>
                );
              })}
            </div>
          ) : <p className="text-sm text-ink/55 mt-3">Your completed sessions will appear here.</p>}
          <div className="mt-4 flex flex-wrap gap-1.5" aria-label="Recent learning activity">
            {(dashboard?.daily_activity || []).slice(-7).map((day) => (
              <span key={day.date} title={`${day.date}: ${day.questions_attempted} questions, ${Math.floor(day.study_seconds / 60)} learning minutes`} className="h-7 min-w-7 rounded bg-primary-50 px-1 text-[10px] text-primary flex items-center justify-center">
                {day.questions_attempted || Math.floor(day.study_seconds / 60)}
              </span>
            ))}
            {!dashboard?.daily_activity?.length && <span className="text-xs text-ink/50">No activity recorded yet.</span>}
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-ink">Browse topics</h2>
            <p className="text-xs text-ink/55">Official or company-specific questions are only shown when provenance has been verified.</p>
          </div>
          <button type="button" onClick={() => setSubjectFilter('all')} className="text-xs text-primary">Show all subjects</button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-[1fr_190px_160px] gap-2">
          <label className="relative">
            <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink/40" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search topics and subtopics" className="w-full rounded-lg border border-border bg-surface text-ink py-2.5 pl-9 pr-3 text-sm" />
          </label>
          <select aria-label="Filter by subject" value={subjectFilter} onChange={(event) => setSubjectFilter(event.target.value)} className="rounded-lg border border-border bg-surface text-ink px-3 py-2.5 text-sm">
            <option value="all">All subjects</option>
            {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
          </select>
          <select aria-label="Filter by difficulty" value={difficultyFilter} onChange={(event) => setDifficultyFilter(event.target.value)} className="rounded-lg border border-border bg-surface text-ink px-3 py-2.5 text-sm">
            <option value="all">All difficulties</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option>
          </select>
        </div>
        {filteredTopics.length ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {filteredTopics.map((topic) => {
              const progress = topicProgress.get(topic.id);
              const status = progress?.status || 'not_started';
              return (
                <article key={topic.id} className="card flex flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] uppercase tracking-wide text-primary font-semibold">{topic.subject_name}</p>
                      <h3 className="font-bold text-ink mt-1">{topic.name}</h3>
                    </div>
                    <span className="text-[10px] rounded-full bg-surface-secondary px-2 py-1 text-ink/60 capitalize">{status.replace('_', ' ')}</span>
                  </div>
                  <p className="text-xs text-ink/60 mt-2 line-clamp-2">{topic.description}</p>
                  <div className="flex justify-between text-xs text-ink/50 mt-3">
                    <span>{topic.question_count} questions</span>
                    <span className="capitalize">{topic.difficulty === '—' ? 'Not rated' : topic.difficulty}</span>
                  </div>
                  {progress?.questions_attempted > 0 && (
                    <div className="mt-3">
                      <div className="flex justify-between text-[11px] text-ink/55"><span>{progress.completion_percentage}% completion · {progress.accuracy}% accuracy</span><span>{progress.questions_attempted} attempted</span></div>
                      <div className="h-1.5 bg-surface-secondary rounded-full mt-1 overflow-hidden"><div className="h-full bg-primary rounded-full" style={{ width: `${progress.completion_percentage}%` }} /></div>
                    </div>
                  )}
                  <button type="button" onClick={() => openTopic(topic.id)} className="btn btn-primary btn-sm w-full mt-4">Start learning</button>
                </article>
              );
            })}
          </div>
        ) : <p className="card text-sm text-ink/60">No topics match these filters.</p>}
      </section>

      <footer className="text-xs text-ink/45 border-t border-border pt-4">
        Company filters are available for preparation organization only. Current questions are labeled general original practice unless verified source information is supplied.
      </footer>
    </div>
  );
};

export default Aptitude;
