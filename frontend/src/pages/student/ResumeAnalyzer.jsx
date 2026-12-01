import { useState, useRef, useEffect } from 'react';
import client from '../../api/client';
import {
  Upload,
  FileText,
  CheckCircle,
  AlertTriangle,
  ChevronRight,
  Target,
  Zap,
  XCircle,
  Award,
  BookOpen,
  Download,
  Clock,
  ArrowLeft,
  Mic,
  Square,
  Volume2,
  Cpu,
} from 'lucide-react';
import {
  RadialBarChart,
  RadialBar,
  PolarAngleAxis,
  ResponsiveContainer,
} from 'recharts';

// ─── Helpers ────────────────────────────────────────────────────────────────

const getScoreColor = (score) => {
  if (score >= 70) return { text: 'text-success', bg: 'bg-success', fill: '#10B981', light: 'bg-success-light text-success-dark border-success/30' };
  if (score >= 45) return { text: 'text-warning', bg: 'bg-warning', fill: '#F59E0B', light: 'bg-warning-light text-warning-dark border-warning/30' };
  return { text: 'text-alert', bg: 'bg-alert', fill: '#EF4444', light: 'bg-alert-light text-alert-dark border-alert/30' };
};

const VERDICT_CONFIG = {
  'Strong Match':    { icon: <CheckCircle size={20} />, cls: 'bg-success-light text-success-dark border border-success/30', label: 'Strong Match' },
  'Potential Match': { icon: <AlertTriangle size={20} />, cls: 'bg-warning-light text-warning-dark border border-warning/30', label: 'Potential Match' },
  'Low Match':       { icon: <XCircle size={20} />, cls: 'bg-alert-light text-alert-dark border border-alert/30', label: 'Low Match' },
};

// Chip component
const Chip = ({ label, variant = 'skill' }) => {
  const styles = {
    skill:    'bg-primary-light text-primary-dark border border-primary/30',
    missing:  'bg-alert-light text-alert-dark border border-alert/30',
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${styles[variant]}`}>
      {label}
    </span>
  );
};

// Progress bar with label
const ScoreBar = ({ label, value }) => {
  const pct = Math.round(Math.min(Math.max(value, 0), 100));
  const { bg, text } = getScoreColor(pct);
  return (
    <div>
      <div className="flex justify-between items-end mb-1">
        <span className="text-sm font-medium text-ink/80 capitalize">{label.replace(/_/g, ' ')}</span>
        <span className={`text-sm font-bold ${text}`}>{pct}%</span>
      </div>
      <div className="w-full bg-surface-secondary rounded-full h-2.5 overflow-hidden">
        <div
          className={`h-2.5 rounded-full transition-all duration-700 ${bg}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};

// ─── Component ───────────────────────────────────────────────────────────────

const ResumeAnalyzer = () => {
  const [file, setFile] = useState(null);
  const [jobDescription, setJobDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [history, setHistory] = useState([]);
  const [activeTab, setActiveTab] = useState('new');
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [auditConversation, setAuditConversation] = useState([]);
  const [auditQuestion, setAuditQuestion] = useState('');
  const [auditAnswer, setAuditAnswer] = useState('');
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditListening, setAuditListening] = useState(false);
  const [auditSpeaking, setAuditSpeaking] = useState(false);
  const [auditStarted, setAuditStarted] = useState(false);
  const [auditLocalModel, setAuditLocalModel] = useState(false);
  const [auditError, setAuditError] = useState('');
  const fileInputRef = useRef(null);
  const auditRecognitionRef = useRef(null);

  const fetchHistory = async () => {
    setLoadingHistory(true);
    try {
      const res = await client.get('/resume/my-scores');
      setHistory(res.data);
    } catch (err) {
      console.error('Failed to fetch history:', err);
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'history') {
      // oxlint-disable-next-line react/set-state-in-effect -- updates follow the async request.
      fetchHistory();
    }
  }, [activeTab]);

  const handleFileChange = (e) => {
    const selected = e.target.files[0];
    if (selected && (selected.type === 'application/pdf' || selected.name.endsWith('.docx') || selected.name.endsWith('.doc'))) {
      setFile(selected);
      setError('');
    } else {
      setFile(null);
      setError('Please upload a valid PDF or DOCX file.');
    }
  };

  const handleDragOver = (e) => e.preventDefault();

  const handleDrop = (e) => {
    e.preventDefault();
    const dropped = e.dataTransfer.files[0];
    if (dropped && (dropped.type === 'application/pdf' || dropped.name.endsWith('.docx') || dropped.name.endsWith('.doc'))) {
      setFile(dropped);
      setError('');
    } else {
      setError('Please upload a valid PDF or DOCX file.');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!file) { setError('Please select a resume file first.'); return; }

    setLoading(true);
    setError('');
    setResult(null);

    const formData = new FormData();
    formData.append('file', file);
    if (jobDescription.trim()) formData.append('job_description', jobDescription);

    try {
      const res = await client.post('/resume/analyze', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setResult(res.data);
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.detail || 'Failed to analyze resume. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const downloadReport = () => {
    if (!result) return;
    const report = {
      ats_score: result.ats_score,
      verdict: result.verdict,
      breakdown: result.breakdown,
      skills: result.skills,
      missing_keywords: result.missing_keywords,
      suggestions: result.suggestions,
      word_count: result.word_count,
      scored_at: result.scored_at,
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'resume_analysis_report.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const speakAuditQuestion = (question) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(question);
    utterance.rate = 0.95;
    utterance.onstart = () => setAuditSpeaking(true);
    utterance.onend = () => setAuditSpeaking(false);
    window.speechSynthesis.speak(utterance);
  };

  const requestAuditQuestion = async (conversation) => {
    setAuditLoading(true);
    setAuditError('');
    try {
      const res = await client.post('/resume/audit-question', {
        resume_text: result.resume_text,
        conversation,
      });
      setAuditQuestion(res.data.question);
      setAuditConversation([...conversation, { role: 'assistant', content: res.data.question }]);
      setAuditLocalModel(res.data.local_model);
      speakAuditQuestion(res.data.question);
    } catch (err) {
      setAuditError(err.response?.data?.detail || 'Unable to start the voice audit.');
    } finally {
      setAuditLoading(false);
    }
  };

  const startAudit = () => {
    setAuditStarted(true);
    setAuditAnswer('');
    setAuditConversation([]);
    requestAuditQuestion([]);
  };

  const stopListening = () => {
    auditRecognitionRef.current?.stop();
    setAuditListening(false);
  };

  const startListening = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setAuditError('Speech recognition is not available in this browser. Type your answer instead.');
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map(resultItem => resultItem[0].transcript)
        .join(' ');
      setAuditAnswer(transcript);
    };
    recognition.onend = () => setAuditListening(false);
    recognition.onerror = () => {
      setAuditListening(false);
      setAuditError('I could not hear that. Try again or type your answer.');
    };
    auditRecognitionRef.current = recognition;
    setAuditError('');
    setAuditListening(true);
    recognition.start();
  };

  const submitAuditAnswer = async () => {
    if (!auditAnswer.trim() || auditLoading) return;
    stopListening();
    const conversation = [...auditConversation, { role: 'user', content: auditAnswer.trim() }];
    setAuditAnswer('');
    await requestAuditQuestion(conversation);
  };

  useEffect(() => () => {
    auditRecognitionRef.current?.stop();
    window.speechSynthesis?.cancel();
  }, []);

  const verdictConf = result ? (VERDICT_CONFIG[result.verdict] || VERDICT_CONFIG['Low Match']) : null;
  const scoreColors = result ? getScoreColor(result.ats_score) : null;

  // ─── Upload Form ────────────────────────────────────────────────────────
  return (
    <div className="space-y-6 animate-fade-in max-w-5xl mx-auto">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-ink tracking-tight">AI Resume Analyzer</h1>
        <p className="text-ink/60">
          Get an instant ATS compatibility score, skill gap analysis, and actionable feedback.
        </p>
      </div>

      {/* Tabs */}
      {!result && (
        <div className="flex space-x-1 bg-surface-secondary p-1 rounded-lg w-fit">
          <button
            onClick={() => setActiveTab('new')}
            className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${
              activeTab === 'new' ? 'bg-surface text-ink shadow-sm' : 'text-ink/60 hover:text-ink'
            }`}
          >
            Analyze New
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`px-4 py-2 text-sm font-medium rounded-md transition-colors flex items-center gap-2 ${
              activeTab === 'history' ? 'bg-surface text-ink shadow-sm' : 'text-ink/60 hover:text-ink'
            }`}
          >
            <Clock size={16} /> History
          </button>
        </div>
      )}

      {/* ── History Panel ── */}
      {!result && activeTab === 'history' && (
        <div className="space-y-4">
          {loadingHistory ? (
            <div className="py-12 flex justify-center">
              <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
            </div>
          ) : history.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {history.map((item) => {
                const conf = VERDICT_CONFIG[item.verdict] || VERDICT_CONFIG['Low Match'];
                const colors = getScoreColor(item.ats_score);
                return (
                  <div
                    key={item.id}
                    onClick={() => setResult(item)}
                    className="card cursor-pointer hover:border-primary/30 transition-all hover:shadow-md"
                  >
                    <div className="flex justify-between items-start mb-4">
                      <div className={`p-2 rounded-lg ${conf.cls} bg-opacity-20`}>
                        {conf.icon}
                      </div>
                      <div className={`text-2xl font-black ${colors.text}`}>
                        {Math.round(item.ats_score)}
                      </div>
                    </div>
                    <h3 className="font-bold text-ink mb-1">Score: {Math.round(item.ats_score)}/100</h3>
                    <p className="text-sm text-ink/60 mb-3">{new Date(item.scored_at).toLocaleDateString()} at {new Date(item.scored_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                    <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${conf.cls}`}>
                      {conf.label}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="card text-center py-12">
              <div className="w-12 h-12 rounded-full bg-surface-secondary text-ink/40 flex items-center justify-center mx-auto mb-3">
                <Clock size={24} />
              </div>
              <h3 className="font-bold text-ink">No history yet</h3>
              <p className="text-sm text-ink/60 mt-1">
                Your past resume analysis scores will appear here.
              </p>
            </div>
          )}
        </div>
      )}

      {/* ── Upload Panel (shown while no result) ── */}
      {!result && activeTab === 'new' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Left: Form */}
          <div className="card h-fit">
            <h2 className="text-lg font-bold text-ink mb-4">Upload Resume</h2>
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Drop zone */}
              <div
                className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors cursor-pointer ${
                  file ? 'border-primary bg-primary-50/50' : 'border-border hover:border-primary/50 hover:bg-surface-secondary'
                }`}
                onDragOver={handleDragOver}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  className="hidden"
                  accept=".pdf,.doc,.docx"
                  onChange={handleFileChange}
                />
                {file ? (
                  <div className="flex flex-col items-center">
                    <div className="w-12 h-12 rounded-full bg-primary/20 text-primary flex items-center justify-center mb-3">
                      <FileText size={24} />
                    </div>
                    <p className="font-medium text-ink">{file.name}</p>
                    <p className="text-xs text-ink/50 mt-1">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); setFile(null); }}
                      className="text-xs text-alert font-medium mt-3 hover:underline"
                    >
                      Remove file
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center">
                    <div className="w-12 h-12 rounded-full bg-surface-secondary text-ink/50 flex items-center justify-center mb-3">
                      <Upload size={24} />
                    </div>
                    <p className="font-medium text-ink">Click to upload or drag and drop</p>
                    <p className="text-xs text-ink/50 mt-1">PDF, DOCX up to 10MB</p>
                  </div>
                )}
              </div>

              {error && <p className="text-sm text-alert">{error}</p>}

              {/* JD textarea */}
              <div>
                <label className="label flex items-center justify-between">
                  <span>Target Job Description <span className="text-ink/40 font-normal">(Optional)</span></span>
                </label>
                <textarea
                  className="input min-h-[120px] resize-y"
                  placeholder="Paste the job description here to see how well your resume matches..."
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                />
                <p className="text-xs text-ink/50 mt-1">Enables TF-IDF cosine similarity matching &amp; keyword gap analysis.</p>
              </div>

              <button
                type="submit"
                className="btn btn-primary w-full py-3"
                disabled={loading || !file}
              >
                {loading ? 'Analyzing with AI...' : 'Analyze Resume'}
              </button>
            </form>
          </div>

          {/* Right: How it works */}
          <div className="space-y-6">
            <div className="card bg-gradient-to-br from-primary-light/30 to-surface border-primary/20">
              <h3 className="font-bold text-ink mb-2 flex items-center gap-2">
                <Target size={18} className="text-primary" /> How it works
              </h3>
              <ul className="space-y-3 text-sm text-ink/80">
                {[
                  'spaCy NER + EntityRuler extracts Skills, Education, and Experience from your resume.',
                  'TF-IDF vectorization computes cosine similarity against the job description.',
                  'Missing critical keywords from the JD are highlighted for you to add.',
                  'ATS Score = 40% TF-IDF match + 30% keyword coverage + 30% formatting quality.',
                ].map((step, i) => (
                  <li key={i} className="flex gap-3">
                    <div className="w-6 h-6 rounded-full bg-primary/20 text-primary flex items-center justify-center flex-shrink-0 font-bold text-xs">
                      {i + 1}
                    </div>
                    <p>{step}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* ── Loading Spinner ── */}
      {loading && (
        <div className="card flex flex-col items-center justify-center py-20">
          <div className="relative w-20 h-20 mb-6">
            <div className="absolute inset-0 rounded-full border-4 border-surface-secondary" />
            <div className="absolute inset-0 rounded-full border-4 border-primary border-t-transparent animate-spin" />
            <div className="absolute inset-0 flex items-center justify-center">
              <FileText size={24} className="text-primary animate-pulse" />
            </div>
          </div>
          <h2 className="text-xl font-bold text-ink mb-2">Analyzing your resume</h2>
          <p className="text-ink/60 max-w-md text-center">
            Running spaCy NLP extraction, TF-IDF cosine similarity, and keyword gap analysis...
          </p>
        </div>
      )}

      {/* ── Results Dashboard ── */}
      {result && !loading && (
        <div className="space-y-6 animate-scale-in">
          {/* Results header */}
          <div className="flex items-center justify-between flex-wrap gap-3">
            <h2 className="text-xl font-bold text-ink">Analysis Results</h2>
            <div className="flex gap-2">
              <button
                onClick={downloadReport}
                className="btn bg-surface-secondary text-ink hover:bg-border btn-sm flex items-center gap-2"
              >
                <Download size={14} /> Download Report
              </button>
              <button
                onClick={() => { setResult(null); setFile(null); setJobDescription(''); }}
                className="btn bg-surface-secondary text-ink hover:bg-border btn-sm flex items-center gap-2"
              >
                <ArrowLeft size={14} /> Back
              </button>
            </div>
          </div>

          {/* ── Row 1: Score + Verdict + Breakdown ── */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* ATS Score radial */}
            <div className="card flex flex-col items-center justify-center py-8">
              <h3 className="font-semibold text-ink/70 mb-4">ATS Compatibility Score</h3>
              <div className="h-40 w-full relative">
                <ResponsiveContainer width="100%" height="100%">
                  <RadialBarChart
                    cx="50%" cy="50%"
                    innerRadius="70%" outerRadius="100%"
                    barSize={15}
                    data={[{ value: result.ats_score, fill: scoreColors.fill }]}
                    startAngle={90} endAngle={-270}
                  >
                    <PolarAngleAxis type="number" domain={[0, 100]} angleAxisId={0} tick={false} />
                    <RadialBar minAngle={15} background clockWise dataKey="value" cornerRadius={10} />
                  </RadialBarChart>
                </ResponsiveContainer>
                <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 text-center">
                  <span className={`text-4xl font-black ${scoreColors.text}`}>
                    {Math.round(result.ats_score)}
                  </span>
                  <span className="text-sm font-medium text-ink/50 block">%</span>
                </div>
              </div>

              {/* Verdict badge */}
              {verdictConf && (
                <div className={`mt-5 flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold ${verdictConf.cls}`}>
                  {verdictConf.icon}
                  {verdictConf.label}
                </div>
              )}

              {/* Word count */}
              {result.word_count && (
                <p className="text-xs text-ink/40 mt-3">{result.word_count} words extracted</p>
              )}
            </div>

            {/* Score Breakdown */}
            <div className="card lg:col-span-2">
              <h3 className="font-semibold text-ink mb-4 border-b border-border pb-3 flex items-center gap-2">
                <Zap size={16} className="text-primary" /> Score Breakdown
              </h3>
              <div className="space-y-5">
                {result.breakdown && Object.entries(result.breakdown).map(([key, value]) => (
                  <ScoreBar key={key} label={key} value={value} />
                ))}
              </div>
              <p className="text-xs text-ink/40 mt-4">
                Formula: 40% TF-IDF Cosine Similarity + 30% Keyword Coverage + 30% Formatting Quality
              </p>
            </div>
          </div>

          {/* ── Row 2: Skills vs Missing Keywords ── */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Extracted Skills */}
            <div className="card">
              <h3 className="font-semibold text-ink mb-3 border-b border-border pb-3 flex items-center gap-2">
                <Award size={16} className="text-primary" />
                Extracted Skills
                <span className="ml-auto text-xs font-normal text-ink/40 bg-surface-secondary px-2 py-0.5 rounded-full">
                  {(result.skills || []).length} found
                </span>
              </h3>
              {result.skills && result.skills.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {result.skills.map((skill, i) => (
                    <Chip key={i} label={skill} variant="skill" />
                  ))}
                </div>
              ) : (
                <p className="text-sm text-ink/40 italic">No skills detected. Make sure your resume has a Skills section.</p>
              )}
            </div>

            {/* Missing Keywords */}
            <div className="card">
              <h3 className="font-semibold text-ink mb-3 border-b border-border pb-3 flex items-center gap-2">
                <XCircle size={16} className="text-alert" />
                Missing Keywords
                <span className="ml-auto text-xs font-normal text-ink/40 bg-surface-secondary px-2 py-0.5 rounded-full">
                  {(result.missing_keywords || []).length} missing
                </span>
              </h3>
              {!jobDescription.trim() ? (
                <p className="text-sm text-ink/40 italic">Provide a job description to see missing keywords.</p>
              ) : result.missing_keywords && result.missing_keywords.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {result.missing_keywords.map((kw, i) => (
                    <Chip key={i} label={kw} variant="missing" />
                  ))}
                </div>
              ) : (
                <div className="flex items-center gap-2 text-success text-sm font-medium">
                  <CheckCircle size={16} /> Great — no critical keyword gaps found!
                </div>
              )}
            </div>
          </div>

          {/* ── Row 3: Suggestions ── */}
          <div className="card">
            <h3 className="font-semibold text-ink mb-4 border-b border-border pb-3 flex items-center gap-2">
              <BookOpen size={16} className="text-alert" /> Improvement Suggestions
            </h3>
            {result.suggestions && result.suggestions.length > 0 ? (
              <ul className="space-y-3">
                {result.suggestions.map((suggestion, idx) => (
                  <li key={idx} className="flex gap-3 items-start p-3 rounded-lg bg-surface-secondary">
                    <ChevronRight size={18} className="text-primary mt-0.5 flex-shrink-0" />
                    <span className="text-sm text-ink/80 leading-relaxed">{suggestion}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex items-center gap-3 p-4 bg-success-light rounded-lg text-success-dark">
                <CheckCircle size={20} />
                <p className="font-medium text-sm">Your resume looks great! No major issues found.</p>
              </div>
            )}
          </div>

          <div className="card border-primary/20 bg-primary-50/30">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h3 className="font-semibold text-ink flex items-center gap-2">
                  <Mic size={18} className="text-primary" /> Voice Resume Auditor
                </h3>
                <p className="text-sm text-ink/60 mt-1 max-w-2xl">
                  Answer one question at a time about the experience, projects, and skills written in your resume.
                </p>
              </div>
              <span className="badge badge-primary flex items-center gap-1.5">
                <Cpu size={13} /> {auditLocalModel ? 'Local model active' : 'Local fallback ready'}
              </span>
            </div>

            {!auditStarted ? (
              <button className="btn btn-primary mt-5" onClick={startAudit} disabled={!result.resume_text}>
                <Volume2 size={17} /> Start Voice Audit
              </button>
            ) : (
              <div className="mt-5 space-y-4">
                <div className="rounded-lg border border-primary/20 bg-surface px-4 py-4">
                  <span className="text-xs font-bold uppercase tracking-wide text-primary">Current question</span>
                  <p className="mt-2 text-base font-medium leading-relaxed text-ink">{auditLoading ? 'Preparing your next question...' : auditQuestion}</p>
                  <button className="btn btn-ghost btn-sm mt-3" onClick={() => speakAuditQuestion(auditQuestion)} disabled={!auditQuestion || auditSpeaking}>
                    <Volume2 size={15} /> {auditSpeaking ? 'Speaking...' : 'Hear question again'}
                  </button>
                </div>

                <textarea
                  className="input min-h-[100px] resize-y bg-surface"
                  placeholder="Speak your answer or type it here..."
                  value={auditAnswer}
                  onChange={event => setAuditAnswer(event.target.value)}
                />

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button className={`btn ${auditListening ? 'btn-alert' : 'btn-secondary'}`} onClick={auditListening ? stopListening : startListening}>
                    {auditListening ? <><Square size={15} /> Stop listening</> : <><Mic size={15} /> Speak answer</>}
                  </button>
                  <button className="btn btn-primary" onClick={submitAuditAnswer} disabled={auditLoading || !auditAnswer.trim()}>
                    {auditLoading ? 'Preparing...' : 'Submit answer'}
                  </button>
                </div>
              </div>
            )}
            {auditError && <p className="mt-3 text-sm text-alert">{auditError}</p>}
          </div>
        </div>
      )}
    </div>
  );
};

export default ResumeAnalyzer;
