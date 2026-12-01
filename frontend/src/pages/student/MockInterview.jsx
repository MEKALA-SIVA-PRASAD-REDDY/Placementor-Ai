import { useState, useRef, useEffect } from 'react';
import client from '../../api/client';
import {
  Video,
  VideoOff,
  Mic,
  StopCircle,
  CheckCircle,
  AlertTriangle,
  Cpu,
  RefreshCw,
  ShieldCheck,
  ShieldAlert,
  Eye,
  ExternalLink,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useInterviewProctor } from '../../hooks/useInterviewProctor';

const MockInterview = () => {
  const [roleTarget, setRoleTarget] = useState('Software Developer');
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcriptText, setTranscriptText] = useState('');
  const [result, setResult] = useState(null);
  const [localModel, setLocalModel] = useState(null);
  const [speechError, setSpeechError] = useState('');
  const [proctorReport, setProctorReport] = useState(null);

  const recognitionRef = useRef(null);

  const {
    videoRef,
    cameraStatus,
    cameraError,
    iframeBlocked,
    attentionState,
    statusNote,
    activeAlert,
    alertsLog,
    warningCount,
    requestCamera,
    stopCamera,
    recalibrate,
    dismissAlert,
    resetProctorStats,
    reportAntiCopyViolation,
  } = useInterviewProctor({
    active: Boolean(session),
    autoRequest: !session && !result,
  });

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = true;
      recognitionRef.current.interimResults = true;

      recognitionRef.current.onresult = (event) => {
        let finalTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          }
        }
        if (finalTranscript) {
          setTranscriptText((prev) => (prev ? `${prev} ${finalTranscript}` : finalTranscript));
        }
      };

      recognitionRef.current.onerror = () => {
        setRecording(false);
        setSpeechError('Microphone input was interrupted. You can type your answer below.');
      };
    }
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    client
      .get('/interview/local-status')
      .then((res) => setLocalModel(res.data))
      .catch(() => setLocalModel({ available: false, model: 'llama3' }));
  }, []);

  const startInterview = async () => {
    const cameraReady = await requestCamera();
    if (!cameraReady) return;

    try {
      setLoading(true);
      resetProctorStats();
      setProctorReport(null);
      const res = await client.post('/interview/start', { role_target: roleTarget });
      setSession(res.data);
      setResult(null);
      setTranscriptText('');
      setSpeechError('');
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const toggleRecording = () => {
    if (recording) {
      recognitionRef.current?.stop();
      setRecording(false);
    } else {
      if (!recognitionRef.current) {
        setSpeechError('Voice recognition is not supported in this browser. Please type your answer below.');
        return;
      }
      setSpeechError('');
      setTranscriptText('');
      recognitionRef.current.start();
      setRecording(true);
    }
  };

  const handleBlockedAction = (actionLabel) => (event) => {
    event.preventDefault();
    reportAntiCopyViolation(`${actionLabel} is disabled during the mock interview`);
  };

  const submitAnswer = async () => {
    if (!transcriptText.trim()) return;

    if (recording) {
      recognitionRef.current?.stop();
      setRecording(false);
    }

    try {
      setLoading(true);
      const res = await client.post(`/interview/${session.session_id}/answer`, {
        answer: transcriptText,
      });

      if (res.data.is_complete) {
        const finalWarnings = [...alertsLog];
        const reportRes = await client.get(`/interview/${session.session_id}/report`);
        setResult(reportRes.data);
        setProctorReport({
          warningCount: finalWarnings.length,
          logs: finalWarnings,
        });
        setSession(null);
        stopCamera();
      } else {
        setSession((prev) => ({
          ...prev,
          current_question: res.data.next_question,
        }));
        setTranscriptText('');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  if (result) {
    return (
      <div className="space-y-6 animate-scale-in max-w-4xl mx-auto">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-ink">Interview Feedback Report</h2>
          <button
            onClick={() => {
              setResult(null);
              setProctorReport(null);
            }}
            className="btn btn-primary btn-sm"
          >
            Start New Interview
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="card flex flex-col items-center justify-center p-6 bg-primary-50 border-primary/20">
            <span className="text-xs font-bold text-primary uppercase tracking-wider mb-2">Overall Score</span>
            <span className="text-4xl font-black text-primary tabular-nums">{result.scores.overall}%</span>
          </div>
          <div className="card flex flex-col items-center justify-center p-6">
            <span className="text-xs font-bold text-ink/60 uppercase tracking-wider mb-2">Relevance</span>
            <span className="text-2xl font-bold text-ink tabular-nums">{result.scores.relevance}/10</span>
          </div>
          <div className="card flex flex-col items-center justify-center p-6">
            <span className="text-xs font-bold text-ink/60 uppercase tracking-wider mb-2">Grammar</span>
            <span className="text-2xl font-bold text-ink tabular-nums">{result.scores.grammar}/10</span>
          </div>
          <div className="card flex flex-col items-center justify-center p-6">
            <span className="text-xs font-bold text-ink/60 uppercase tracking-wider mb-2">Filler Words</span>
            <span className="text-2xl font-bold text-ink tabular-nums">{result.scores.filler_score}/10</span>
          </div>
        </div>

        {proctorReport && (
          <div className="card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              {proctorReport.warningCount === 0 ? (
                <ShieldCheck size={22} className="text-success shrink-0 mt-0.5" />
              ) : (
                <ShieldAlert size={22} className="text-warning shrink-0 mt-0.5" />
              )}
              <div>
                <h3 className="font-bold text-ink text-sm">Camera Proctoring Summary</h3>
                <p className="text-xs text-ink/60 mt-0.5">
                  {proctorReport.warningCount === 0
                    ? 'Clean session — no away-from-camera or tab-switch alerts triggered.'
                    : `${proctorReport.warningCount} proctoring alert${proctorReport.warningCount > 1 ? 's' : ''} recorded during this interview.`}
                </p>
              </div>
            </div>
            <span
              className={`badge whitespace-nowrap ${
                proctorReport.warningCount === 0 ? 'badge-success' : 'badge-warning'
              }`}
            >
              {proctorReport.warningCount} Alerts
            </span>
          </div>
        )}

        <div className="space-y-4">
          <h3 className="font-bold text-ink text-lg">Detailed Transcript</h3>
          {result.transcript
            .filter((t) => t.answer)
            .map((item, idx) => (
              <div key={idx} className="card">
                <div className="mb-4 pb-4 border-b border-border">
                  <span className="text-sm font-bold text-primary mb-1 block">Question {idx + 1}</span>
                  <p className="font-medium text-ink">{item.question}</p>
                </div>
                <div className="mb-4">
                  <span className="text-xs font-bold text-ink/50 uppercase block mb-2">Your Answer</span>
                  <p className="text-sm text-ink/80 leading-relaxed bg-surface-secondary p-4 rounded-lg">{item.answer}</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-border">
                  <div>
                    <span className="text-xs font-bold text-success uppercase flex items-center gap-1 mb-2">
                      <CheckCircle size={14} /> Expected Concepts Hit
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {item.scores.key_concepts_hit.length > 0 ? (
                        item.scores.key_concepts_hit.map((c) => (
                          <span key={c} className="px-2 py-1 bg-success-light text-success-dark rounded text-xs font-medium">
                            {c}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-ink/40">None identified</span>
                      )}
                    </div>
                  </div>
                  <div>
                    <span className="text-xs font-bold text-alert uppercase flex items-center gap-1 mb-2">
                      <AlertTriangle size={14} /> Concepts Missed
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {item.scores.key_concepts_missed.length > 0 ? (
                        item.scores.key_concepts_missed.map((c) => (
                          <span key={c} className="px-2 py-1 bg-alert-light text-alert-dark rounded text-xs font-medium">
                            {c}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-ink/40">None identified</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in max-w-5xl mx-auto">
      {/* Popup Alert Modal when student looks away / switches tab / tries copy-paste */}
      {activeAlert && session && (
        <div
          className="modal-overlay p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="proctor-alert-title"
          aria-describedby="proctor-alert-desc"
        >
          <div className="modal-content p-6 border-2 border-alert shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-full bg-alert-light text-alert flex items-center justify-center shrink-0">
                <AlertTriangle size={24} />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-alert">
                  Proctoring Alert · Warning #{warningCount}
                </p>
                <h3 id="proctor-alert-title" className="text-lg font-bold text-ink mt-0.5">
                  Student Seeing Away From Camera
                </h3>
              </div>
            </div>

            <div className="rounded-lg bg-alert-light border border-alert/25 p-3.5">
              <p id="proctor-alert-desc" className="text-sm font-medium text-alert-dark">
                {activeAlert.reason}
              </p>
              <p className="text-xs text-ink/70 mt-1">
                Please keep your face centered in front of the webcam and remain on this tab. Copy and paste are disabled during the mock interview.
              </p>
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-xs text-ink/50 font-mono tabular-nums">
                Logged at {activeAlert.timestamp}
              </span>
              <button
                type="button"
                onClick={dismissAlert}
                className="btn btn-primary btn-sm"
              >
                I&apos;m Back — Resume
              </button>
            </div>
          </div>
        </div>
      )}

      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-ink tracking-tight flex items-center gap-2">
              <Video className="text-primary" /> AI Mock Interview
            </h1>
            <p className="text-ink/60">Practice speaking and answering behavioral/technical questions with camera proctoring.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/student/resume" className="btn btn-secondary btn-sm">
              Upload Resume
            </Link>
            <div
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${
                localModel?.available
                  ? 'border-success/20 bg-success-light text-success-dark'
                  : 'border-border bg-surface text-ink/60'
              }`}
            >
              {localModel?.available ? <Cpu size={14} /> : <RefreshCw size={14} />}
              {localModel?.available ? `AI Model: ${localModel.model}` : 'Built-in scoring active'}
            </div>
          </div>
        </div>
      </div>

      {!session ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <div className="card space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-primary-50 text-primary rounded-xl flex items-center justify-center shrink-0">
                <Mic size={24} />
              </div>
              <div>
                <h2 className="text-xl font-bold text-ink">Ready for your interview?</h2>
                <p className="text-sm text-ink/60">Select your target role and allow camera access to start.</p>
              </div>
            </div>

            <div className="rounded-lg border border-primary/15 bg-primary-50/70 px-4 py-3 text-left">
              <div className="flex items-center gap-2 text-sm font-semibold text-primary-dark">
                <ShieldCheck size={16} />
                Camera Proctoring Enabled
              </div>
              <p className="mt-1 text-xs leading-relaxed text-ink/70">
                Your webcam stays active locally in the browser to monitor focus and prevent copying. If you look away or switch tabs, an alert popup will notify you.
              </p>
            </div>

            <div>
              <label className="label">Target Role</label>
              <select
                className="input"
                value={roleTarget}
                onChange={(e) => setRoleTarget(e.target.value)}
              >
                <option value="General">General / HR</option>
                <option value="Software Developer">Software Developer</option>
                <option value="Data Analyst">Data Analyst</option>
                <option value="Business Analyst">Business Analyst</option>
              </select>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                className="btn btn-secondary flex-1"
                onClick={requestCamera}
                disabled={cameraStatus === 'requesting'}
              >
                <Video size={17} />
                {cameraStatus === 'active'
                  ? 'Camera Ready'
                  : cameraStatus === 'requesting'
                    ? 'Requesting...'
                    : cameraStatus === 'denied' || cameraStatus === 'unavailable'
                      ? 'Retry Camera'
                      : 'Allow Camera'}
              </button>
              <button
                type="button"
                className="btn btn-primary flex-1"
                onClick={startInterview}
                disabled={loading || cameraStatus === 'requesting'}
              >
                {loading ? 'Starting...' : 'Start Interview'}
              </button>
            </div>

            <Link to="/student/resume" className="block text-sm font-medium text-primary hover:text-primary-dark">
              Upload a resume for the Voice Resume Auditor
            </Link>
          </div>

          <div className="card space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-ink flex items-center gap-2">
                <Eye size={18} className="text-primary" /> Camera Preview
              </h3>
              <span
                className={`text-xs font-medium px-2.5 py-0.5 rounded-full ${
                  cameraStatus === 'active'
                    ? 'bg-success-light text-success-dark'
                    : cameraStatus === 'denied' || cameraStatus === 'unavailable'
                      ? 'bg-alert-light text-alert-dark'
                      : 'bg-surface-secondary text-ink/60'
                }`}
              >
                {cameraStatus === 'active'
                  ? 'Camera Allowed'
                  : cameraStatus === 'requesting'
                    ? 'Waiting for Permission'
                    : cameraStatus === 'denied'
                      ? 'Permission Denied'
                      : cameraStatus === 'unavailable'
                        ? 'Unavailable'
                        : 'Camera Off'}
              </span>
            </div>

            <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-surface-secondary border border-border flex items-center justify-center">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover -scale-x-100 ${cameraStatus === 'active' ? 'opacity-100' : 'opacity-0 pointer-events-none absolute inset-0'}`}
              />
              {cameraStatus !== 'active' && (
                <div className="text-center p-6 space-y-2 relative z-10">
                  <VideoOff size={32} className="mx-auto text-ink/40" />
                  <p className="text-sm font-medium text-ink/70">
                    {cameraStatus === 'requesting' ? 'Waiting for browser camera permission...' : 'Camera preview will appear here'}
                  </p>
                  <p className="text-xs text-ink/50">
                    {cameraStatus === 'requesting'
                      ? 'Click Allow in the browser permission prompt.'
                      : 'Click "Allow Camera" or "Start Interview" to enable your webcam.'}
                  </p>
                </div>
              )}
            </div>

            {cameraError && (
              <div className="rounded-lg bg-alert-light border border-alert/25 p-3.5 text-xs text-alert-dark space-y-2.5" role="alert">
                <div className="flex items-start gap-2">
                  <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                  <span>{cameraError}</span>
                </div>
                {iframeBlocked && (
                  <a
                    href={typeof window !== 'undefined' ? window.location.href : '/student/interview'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-primary btn-sm inline-flex items-center gap-1.5"
                  >
                    <ExternalLink size={14} /> Open in New Tab to Allow Camera
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-6 items-start">
          <div className="card space-y-6 animate-scale-in">
            <div className="flex flex-wrap justify-between items-center gap-2 pb-4 border-b border-border">
              <div className="flex items-center gap-2">
                <span className="badge badge-primary">{session.current_question.category}</span>
                <span className="text-sm font-medium text-ink/60">
                  Question {session.current_question.index + 1}
                </span>
              </div>
              <span className="text-xs text-ink/55 flex items-center gap-1.5">
                <ShieldCheck size={14} className="text-primary" /> Anti-copy &amp; camera guard active
              </span>
            </div>

            <div
              className="py-6 px-4 text-center select-none"
              onCopy={handleBlockedAction('Copying interview questions')}
              onContextMenu={(e) => e.preventDefault()}
            >
              <h2 className="text-2xl font-bold text-ink leading-relaxed">
                &ldquo;{session.current_question.question}&rdquo;
              </h2>
            </div>

            <div className="bg-surface-secondary p-4 rounded-xl border border-border">
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs font-bold text-ink/50 uppercase">Your Answer</span>
                {recording && (
                  <span className="flex items-center gap-1 text-xs font-bold text-alert animate-pulse">
                    <span className="w-2 h-2 rounded-full bg-alert" /> Recording
                  </span>
                )}
              </div>

              <textarea
                className="w-full bg-transparent border-none resize-none focus:ring-0 focus:outline-none p-0 text-ink text-sm min-h-[120px]"
                placeholder={
                  recording
                    ? 'Listening...'
                    : 'Type your answer or click the microphone to speak (copy/paste disabled)...'
                }
                value={transcriptText}
                onChange={(e) => setTranscriptText(e.target.value)}
                onPaste={handleBlockedAction('Pasting answers')}
                onCopy={handleBlockedAction('Copying answers')}
                onCut={handleBlockedAction('Cutting text')}
              />
            </div>

            {speechError && <p className="text-sm text-alert">{speechError}</p>}

            <div className="flex flex-wrap justify-between items-center gap-3 pt-2">
              <button
                type="button"
                className={`btn ${
                  recording
                    ? 'bg-alert text-white hover:brightness-95'
                    : 'bg-surface-secondary text-ink hover:bg-surface-tertiary'
                } transition-colors`}
                onClick={toggleRecording}
              >
                {recording ? (
                  <>
                    <StopCircle size={18} /> Stop Recording
                  </>
                ) : (
                  <>
                    <Mic size={18} /> Speak Answer
                  </>
                )}
              </button>

              <button
                type="button"
                className="btn btn-primary"
                onClick={submitAnswer}
                disabled={loading || !transcriptText.trim()}
              >
                {loading ? 'Analyzing...' : 'Submit Answer'}
              </button>
            </div>
          </div>

          <aside className="card space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-ink flex items-center gap-2">
                <Video size={16} className="text-primary" /> Live Proctoring
              </h3>
              <span
                className={`text-xs font-semibold px-2 py-0.5 rounded-full tabular-nums ${
                  warningCount === 0
                    ? 'bg-success-light text-success-dark'
                    : 'bg-alert-light text-alert-dark'
                }`}
              >
                {warningCount} Warning{warningCount === 1 ? '' : 's'}
              </span>
            </div>

            <div
              className={`relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-surface-secondary border-2 transition-colors ${
                attentionState === 'warning'
                  ? 'border-alert'
                  : attentionState === 'focused'
                    ? 'border-success/60'
                    : 'border-border'
              }`}
            >
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover -scale-x-100"
              />
            </div>

            <div
              className={`rounded-lg px-3 py-2 text-xs font-medium flex items-center justify-between gap-2 ${
                attentionState === 'warning'
                  ? 'bg-alert-light text-alert-dark'
                  : attentionState === 'focused'
                    ? 'bg-success-light text-success-dark'
                    : 'bg-surface-secondary text-ink/70'
              }`}
            >
              <span className="truncate">{statusNote}</span>
              <button
                type="button"
                onClick={recalibrate}
                className="underline shrink-0 hover:opacity-80"
                title="Re-center face baseline"
              >
                Recalibrate
              </button>
            </div>

            {alertsLog.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-border">
                <p className="text-xs font-semibold text-ink/60">Recent Alerts</p>
                <div className="max-h-36 overflow-y-auto space-y-1.5">
                  {alertsLog.slice(0, 4).map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-md bg-alert-light/70 border border-alert/20 px-2.5 py-1.5 text-[11px] text-alert-dark"
                    >
                      <div className="flex justify-between gap-2 font-semibold">
                        <span>Away / Flagged</span>
                        <span className="font-mono tabular-nums">{entry.timestamp}</span>
                      </div>
                      <p className="text-ink/75 mt-0.5">{entry.reason}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
};

export default MockInterview;
