import { useState, useRef, useEffect } from 'react';
import client from '../../api/client';
import { Video, Mic, StopCircle, CheckCircle, AlertTriangle, Cpu, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';

const MockInterview = () => {
  const [roleTarget, setRoleTarget] = useState('Software Developer');
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcriptText, setTranscriptText] = useState('');
  const [result, setResult] = useState(null);
  const [localModel, setLocalModel] = useState(null);
  const [speechError, setSpeechError] = useState('');
  
  // Speech recognition API
  const recognitionRef = useRef(null);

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
          setTranscriptText(prev => (prev ? `${prev} ${finalTranscript}` : finalTranscript));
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
    client.get('/interview/local-status')
      .then(res => setLocalModel(res.data))
      .catch(() => setLocalModel({ available: false, model: 'llama3' }));
  }, []);

  const startInterview = async () => {
    try {
      setLoading(true);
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
      setTranscriptText(''); // Clear previous text
      recognitionRef.current.start();
      setRecording(true);
    }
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
        answer: transcriptText
      });
      
      if (res.data.is_complete) {
        // Fetch full report
        const reportRes = await client.get(`/interview/${session.session_id}/report`);
        setResult(reportRes.data);
        setSession(null);
      } else {
        setSession(prev => ({
          ...prev,
          current_question: res.data.next_question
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
            onClick={() => {setResult(null);}}
            className="btn btn-primary btn-sm"
          >
            Start New Interview
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="card flex flex-col items-center justify-center p-6 bg-primary-50 border-primary/20">
            <span className="text-xs font-bold text-primary uppercase tracking-wider mb-2">Overall Score</span>
            <span className="text-4xl font-black text-primary">{result.scores.overall}%</span>
          </div>
          <div className="card flex flex-col items-center justify-center p-6">
            <span className="text-xs font-bold text-ink/60 uppercase tracking-wider mb-2">Relevance</span>
            <span className="text-2xl font-bold text-ink">{result.scores.relevance}/10</span>
          </div>
          <div className="card flex flex-col items-center justify-center p-6">
            <span className="text-xs font-bold text-ink/60 uppercase tracking-wider mb-2">Grammar</span>
            <span className="text-2xl font-bold text-ink">{result.scores.grammar}/10</span>
          </div>
          <div className="card flex flex-col items-center justify-center p-6">
            <span className="text-xs font-bold text-ink/60 uppercase tracking-wider mb-2">Filler Words</span>
            <span className="text-2xl font-bold text-ink">{result.scores.filler_score}/10</span>
          </div>
        </div>

        <div className="space-y-4">
          <h3 className="font-bold text-ink text-lg">Detailed Transcript</h3>
          {result.transcript.filter(t => t.answer).map((item, idx) => (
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
                      item.scores.key_concepts_hit.map(c => (
                        <span key={c} className="px-2 py-1 bg-success/10 text-success-dark rounded text-xs font-medium">{c}</span>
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
                      item.scores.key_concepts_missed.map(c => (
                        <span key={c} className="px-2 py-1 bg-alert-light text-alert-dark rounded text-xs font-medium">{c}</span>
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
    <div className="space-y-6 animate-fade-in max-w-4xl mx-auto">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-ink tracking-tight flex items-center gap-2">
              <Video className="text-primary" /> AI Mock Interview
            </h1>
            <p className="text-ink/60">Practice speaking and answering behavioral/technical questions.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/student/resume" className="btn btn-secondary btn-sm">
              Upload Resume
            </Link>
            <div className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${localModel?.available ? 'border-success/20 bg-success/10 text-success-dark' : 'border-border bg-surface text-ink/60'}`}>
              {localModel?.available ? <Cpu size={14} /> : <RefreshCw size={14} />}
              {localModel?.available ? `Local AI: ${localModel.model}` : 'Built-in scoring active'}
            </div>
          </div>
        </div>
      </div>

      {!session ? (
        <div className="card max-w-md mx-auto text-center py-12">
          <div className="w-16 h-16 bg-primary-50 text-primary rounded-full flex items-center justify-center mx-auto mb-6">
            <Mic size={32} />
          </div>
          <h2 className="text-xl font-bold text-ink mb-2">Ready for your interview?</h2>
          <p className="text-sm text-ink/60 mb-8">Select your target role and the AI will ask you relevant questions. You can use your microphone to answer.</p>

          <div className="mb-6 rounded-lg border border-primary/15 bg-primary-50/60 px-4 py-3 text-left">
            <div className="flex items-center gap-2 text-sm font-semibold text-primary-dark">
              <Cpu size={16} />
              {localModel?.available ? 'Local model connected' : 'Local model optional'}
            </div>
            <p className="mt-1 text-xs leading-relaxed text-ink/60">
              {localModel?.available
                ? `${localModel.model} will add coaching feedback after each answer.`
                : 'Start Ollama with llama3 to enable local coaching feedback. The interview works without it.'}
            </p>
          </div>
          
          <div className="mb-6 text-left">
            <label className="label">Target Role</label>
            <select 
              className="input"
              value={roleTarget}
              onChange={e => setRoleTarget(e.target.value)}
            >
              <option value="General">General / HR</option>
              <option value="Software Developer">Software Developer</option>
              <option value="Data Analyst">Data Analyst</option>
              <option value="Business Analyst">Business Analyst</option>
            </select>
          </div>
          
          <button 
            className="btn btn-primary w-full py-3"
            onClick={startInterview}
            disabled={loading}
          >
            {loading ? 'Starting...' : 'Start Interview'}
          </button>
          <Link to="/student/resume" className="mt-3 block text-sm font-medium text-primary hover:text-primary-dark">
            Upload a resume for the Voice Resume Auditor
          </Link>
        </div>
      ) : (
        <div className="card space-y-6 animate-scale-in">
          <div className="flex justify-between items-center pb-4 border-b border-border">
            <div className="flex items-center gap-2">
              <span className="badge badge-primary">{session.current_question.category}</span>
              <span className="text-sm font-medium text-ink/60">Question {session.current_question.index + 1}</span>
            </div>
          </div>

          <div className="py-8 px-4 text-center">
            <h2 className="text-2xl font-bold text-ink leading-relaxed">
              "{session.current_question.question}"
            </h2>
          </div>

          <div className="bg-surface-secondary p-4 rounded-xl border border-border">
            <div className="flex justify-between items-center mb-2">
              <span className="text-xs font-bold text-ink/50 uppercase">Your Answer</span>
              {recording && <span className="flex items-center gap-1 text-xs font-bold text-alert animate-pulse"><div className="w-2 h-2 rounded-full bg-alert"></div> Recording</span>}
            </div>
            
            <textarea 
              className="w-full bg-transparent border-none resize-none focus:ring-0 p-0 text-ink/80 text-sm min-h-[100px]"
              placeholder={recording ? 'Listening...' : 'Type your answer or click the microphone to speak...'}
              value={transcriptText}
              onChange={(e) => setTranscriptText(e.target.value)}
            ></textarea>
          </div>

          {speechError && (
            <p className="text-sm text-alert">{speechError}</p>
          )}

          <div className="flex justify-between items-center pt-4">
            <button 
              className={`btn ${recording ? 'bg-alert text-white hover:bg-alert-dark' : 'bg-surface-secondary text-ink hover:bg-border'} transition-colors`}
              onClick={toggleRecording}
            >
              {recording ? <><StopCircle size={18} className="mr-2" /> Stop Recording</> : <><Mic size={18} className="mr-2" /> Speak Answer</>}
            </button>
            
            <button 
              className="btn btn-primary"
              onClick={submitAnswer}
              disabled={loading || !transcriptText.trim()}
            >
              {loading ? 'Analyzing...' : 'Submit Answer'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default MockInterview;
