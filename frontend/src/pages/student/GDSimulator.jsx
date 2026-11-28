import { useState, useEffect, useRef } from 'react';
import client from '../../api/client';
import { MessageSquare, Send, ChevronRight, Search, Cpu, AlertCircle, LoaderCircle } from 'lucide-react';
import {
  RadialBarChart, RadialBar, PolarAngleAxis, ResponsiveContainer
} from 'recharts';

const GDSimulator = () => {
  const [topics, setTopics] = useState([]);
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [inputText, setInputText] = useState('');
  const [result, setResult] = useState(null);
  const [companyName, setCompanyName] = useState('');
  const [companyAnalysis, setCompanyAnalysis] = useState(null);
  const [analyzingCompany, setAnalyzingCompany] = useState(false);
  const [companyError, setCompanyError] = useState('');
  
  const messagesEndRef = useRef(null);

  useEffect(() => {
    const fetchTopics = async () => {
      try {
        const res = await client.get('/gd/topics');
        setTopics(res.data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchTopics();
  }, []);

  useEffect(() => {
    // Scroll to bottom when messages change
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [session?.transcript]);

  const startGD = async (topicName) => {
    try {
      setLoading(true);
      const res = await client.post('/gd/start', { topic: topicName });
      setSession(res.data);
      setResult(null);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const analyzeCompany = async (event) => {
    event.preventDefault();
    if (!companyName.trim() || analyzingCompany) return;
    setAnalyzingCompany(true);
    setCompanyError('');
    try {
      const res = await client.post('/gd/analyze-company', { company_name: companyName.trim() });
      setCompanyAnalysis(res.data);
    } catch (err) {
      setCompanyError(err.response?.data?.detail || 'The local ML model could not analyze this company.');
    } finally {
      setAnalyzingCompany(false);
    }
  };

  const startGeneratedGD = async () => {
    if (!companyAnalysis) return;
    try {
      setLoading(true);
      const res = await client.post('/gd/start', {
        topic: companyAnalysis.topic,
        description: `Company analysis for ${companyAnalysis.company_name}`,
        points: companyAnalysis.points,
      });
      setSession(res.data);
      setResult(null);
    } catch (err) {
      setCompanyError(err.response?.data?.detail || 'Unable to start the generated discussion.');
    } finally {
      setLoading(false);
    }
  };

  const submitTurn = async (e) => {
    e.preventDefault();
    if (!inputText.trim() || loading) return;

    const currentText = inputText;
    setInputText('');
    setLoading(true);

    try {
      const res = await client.post(`/gd/${session.session_id}/turn`, { text: currentText });
      
      if (res.data.is_complete) {
        setResult(res.data.scores);
        setSession(prev => ({ ...prev, transcript: res.data.transcript, is_complete: true }));
      } else {
        setSession(prev => ({
          ...prev,
          transcript: res.data.transcript,
          turns_remaining: res.data.turns_remaining
        }));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  if (loading && !session) return <div className="animate-pulse-soft">Loading...</div>;

  // View 1: Topic Selection
  if (!session && !result) {
    return (
      <div className="space-y-6 animate-fade-in max-w-4xl mx-auto">
        <div>
          <h1 className="text-2xl font-bold text-ink tracking-tight flex items-center gap-2">
            <MessageSquare className="text-primary" /> GD Simulator
          </h1>
          <p className="text-ink/60">Practice group discussions with AI participants. Participate, argue, and conclude.</p>
        </div>

        <div className="card border-primary/20 bg-primary-50/30">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Cpu size={20} />
            </div>
            <div>
              <h2 className="font-bold text-ink">Generate a company discussion</h2>
              <p className="text-sm text-ink/60 mt-1">Enter a company name to create one topic and three technical collaboration points with local AI.</p>
            </div>
          </div>
          <form onSubmit={analyzeCompany} className="mt-4 flex flex-col sm:flex-row gap-2">
            <input
              className="input flex-1 bg-surface"
              value={companyName}
              onChange={event => setCompanyName(event.target.value)}
              placeholder="Enter company name, for example TechCorp"
              disabled={analyzingCompany}
            />
            <button className="btn btn-primary sm:min-w-44" disabled={analyzingCompany || !companyName.trim()}>
              {analyzingCompany ? <><LoaderCircle size={17} className="animate-spin" /> ML Model Analyzing...</> : <><Search size={17} /> Analyze Company</>}
            </button>
          </form>
          {companyError && <p className="mt-3 flex items-center gap-2 text-sm text-alert"><AlertCircle size={15} /> {companyError}</p>}

          {companyAnalysis && (
            <div className="mt-5 rounded-lg border border-primary/20 bg-surface p-4 animate-fade-in">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="badge badge-primary">{companyAnalysis.local_model ? 'Local model result' : 'Offline fallback result'}</span>
                <span className="text-xs text-ink/50">{companyAnalysis.company_name}</span>
              </div>
              <h3 className="mt-3 text-lg font-bold text-ink">{companyAnalysis.topic}</h3>
              <div className="mt-3 grid gap-2">
                {companyAnalysis.points.slice(0, 3).map((point, index) => (
                  <div key={point} className="flex gap-3 rounded-md bg-surface-secondary px-3 py-2 text-sm text-ink/80">
                    <span className="font-bold text-primary">{index + 1}</span>
                    <span>{point}</span>
                  </div>
                ))}
              </div>
              <button className="btn btn-primary btn-sm mt-4" onClick={startGeneratedGD} disabled={loading}>
                Start This Discussion
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {topics.map((t, idx) => (
            <div key={idx} className="card hover:border-primary/50 transition-colors cursor-pointer group" onClick={() => startGD(t.topic)}>
              <h3 className="font-bold text-ink mb-2 group-hover:text-primary transition-colors">{t.topic}</h3>
              <p className="text-sm text-ink/60 line-clamp-2">{t.description}</p>
              <div className="mt-4 flex justify-between items-center">
                <span className="text-xs font-medium text-ink/40">AI Participants included</span>
                <ChevronRight size={16} className="text-primary opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // View 2 & 3: Chat Interface (Active or Completed)
  return (
    <div className="h-[calc(100vh-8rem)] flex flex-col max-w-5xl mx-auto animate-scale-in">
      {/* Header */}
      <div className="card mb-4 shrink-0 flex justify-between items-center !p-4">
        <div>
          <h2 className="font-bold text-ink">{session.topic}</h2>
          <p className="text-xs text-ink/60">{session.description}</p>
        </div>
        {!session.is_complete ? (
          <div className="text-right">
            <span className="badge badge-primary">{session.turns_remaining} turns remaining</span>
          </div>
        ) : (
          <div className="text-right">
            <span className="badge bg-success/10 text-success-dark border-success/20">Discussion Completed</span>
          </div>
        )}
      </div>

      {/* Chat Area */}
      <div className="flex-1 card overflow-hidden flex flex-col !p-0 border border-border shadow-sm mb-4">
        <div className="flex-1 overflow-y-auto p-4 space-y-6 bg-surface-secondary/30">
          {session.transcript.map((msg, idx) => {
            const isStudent = msg.speaker === 'student';
            return (
              <div key={idx} className={`flex ${isStudent ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[80%] rounded-2xl px-5 py-3 ${isStudent ? 'bg-primary text-white rounded-br-none' : 'bg-surface border border-border shadow-sm rounded-bl-none'}`}>
                  <div className={`text-xs font-bold mb-1 ${isStudent ? 'text-white/70 text-right' : 'text-primary'}`}>
                    {isStudent ? 'You' : msg.speaker}
                  </div>
                  <p className={`text-sm leading-relaxed ${isStudent ? 'text-white' : 'text-ink/80'}`}>{msg.text}</p>
                </div>
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Area */}
        {!session.is_complete && (
          <div className="p-4 bg-surface border-t border-border">
            <form onSubmit={submitTurn} className="flex gap-2 relative">
              <input 
                type="text" 
                className="input flex-1 pr-12 bg-surface-secondary"
                placeholder="Type your argument or response..."
                value={inputText}
                onChange={e => setInputText(e.target.value)}
                disabled={loading}
              />
              <button 
                type="submit" 
                className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-primary hover:bg-primary-50 rounded-lg transition-colors disabled:opacity-50"
                disabled={loading || !inputText.trim()}
              >
                <Send size={18} />
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Results View (Appears Below when complete) */}
      {result && (
        <div className="card shrink-0 animate-fade-in border-primary/20 bg-primary-50/30">
          <h3 className="font-bold text-ink mb-4 text-lg">AI Performance Review</h3>
          
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            <div className="flex flex-col items-center justify-center">
              <div className="h-24 w-24 relative mb-2">
                <ResponsiveContainer width="100%" height="100%">
                  <RadialBarChart cx="50%" cy="50%" innerRadius="70%" outerRadius="100%" barSize={8} data={[{ value: result.overall, fill: '#7C3AED' }]} startAngle={90} endAngle={-270}>
                    <PolarAngleAxis type="number" domain={[0, 100]} angleAxisId={0} tick={false} />
                    <RadialBar background clockWise dataKey="value" cornerRadius={10} />
                  </RadialBarChart>
                </ResponsiveContainer>
                <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 text-center">
                  <span className="text-xl font-bold text-primary">{result.overall}%</span>
                </div>
              </div>
              <span className="text-xs font-bold text-ink/60 uppercase">Overall Score</span>
            </div>

            <div className="md:col-span-3 grid grid-cols-3 gap-4">
              <div className="bg-surface p-4 rounded-xl border border-border">
                <span className="text-xs font-bold text-ink/60 uppercase block mb-1">Relevance</span>
                <span className="text-xl font-bold text-ink">{result.relevance}/10</span>
                <p className="text-xs text-ink/50 mt-1">Staying on topic</p>
              </div>
              <div className="bg-surface p-4 rounded-xl border border-border">
                <span className="text-xs font-bold text-ink/60 uppercase block mb-1">Logic</span>
                <span className="text-xl font-bold text-ink">{result.logic}/10</span>
                <p className="text-xs text-ink/50 mt-1">Argument structure</p>
              </div>
              <div className="bg-surface p-4 rounded-xl border border-border">
                <span className="text-xs font-bold text-ink/60 uppercase block mb-1">Grammar</span>
                <span className="text-xl font-bold text-ink">{result.grammar}/10</span>
                <p className="text-xs text-ink/50 mt-1">Language accuracy</p>
              </div>
            </div>
          </div>
          
          <div className="mt-6 text-right">
             <button onClick={() => {setSession(null); setResult(null);}} className="btn btn-primary btn-sm">Try Another Topic</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default GDSimulator;
