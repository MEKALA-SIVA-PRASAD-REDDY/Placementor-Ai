import { useState, useEffect } from 'react';
import { useAuth } from '../../hooks/useAuth';
import client from '../../api/client';
import { 
  Briefcase, 
  Target, 
  BrainCircuit,
  MessageSquare,
  FileText
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  RadialBarChart,
  RadialBar,
  ResponsiveContainer,
  PolarAngleAxis
} from 'recharts';

const StudentDashboard = () => {
  const { user } = useAuth();
  const [readiness, setReadiness] = useState(null);
  const [drives, setDrives] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [readinessRes, drivesRes] = await Promise.all([
          client.get('/readiness/me'),
          client.get('/drives/eligible').catch(() => client.get('/drives')),
        ]);
        const openDrives = (drivesRes.data || []).filter((d) =>
          ['active', 'upcoming'].includes((d.status || '').toLowerCase())
        );
        openDrives.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
        setReadiness(readinessRes.data);
        setDrives(openDrives.slice(0, 3));
      } catch (err) {
        console.error("Failed to fetch student dashboard data", err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  if (loading) {
    return <div className="animate-pulse-soft">Loading dashboard...</div>;
  }

  // Fallback if no readiness score exists yet
  const readinessData = readiness?.overall ? readiness : {
    overall: 0,
    resume_pct: 0,
    interview_pct: 0,
    gd_pct: 0,
    aptitude_pct: 0
  };

  const chartData = [
    { name: 'Overall', value: readinessData.overall, fill: '#7C3AED' }, // primary
  ];

  const getScoreColor = (score) => {
    if (score >= 80) return 'text-success bg-success/10 border-success/20';
    if (score >= 60) return 'text-warning-dark bg-warning-light border-warning/20';
    return 'text-alert-dark bg-alert-light border-alert/20';
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-ink tracking-tight">Welcome back, {user?.name}</h1>
        <p className="text-ink/60">Track your placement readiness and explore opportunities.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Readiness Score Card */}
        <div className="card lg:col-span-1 flex flex-col items-center justify-center relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-bl-full -z-10"></div>
          <h2 className="text-lg font-bold text-ink self-start w-full">Career Readiness</h2>
          
          <div className="h-48 w-full mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <RadialBarChart 
                cx="50%" cy="50%" 
                innerRadius="70%" outerRadius="100%" 
                barSize={15} data={chartData} 
                startAngle={90} endAngle={-270}
              >
                <PolarAngleAxis type="number" domain={[0, 100]} angleAxisId={0} tick={false} />
                <RadialBar
                  minAngle={15}
                  background
                  clockWise
                  dataKey="value"
                  cornerRadius={10}
                />
              </RadialBarChart>
            </ResponsiveContainer>
            <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 text-center mt-6">
              <span className="text-4xl font-black text-ink">{readinessData.overall}</span>
              <span className="text-sm font-medium text-ink/50 block">%</span>
            </div>
          </div>
          <p className="text-sm text-center text-ink/60 mt-2">
            Your overall readiness score based on AI assessments.
          </p>
        </div>

        {/* Breakdown Cards */}
        <div className="lg:col-span-2 grid grid-cols-2 gap-4">
          <div className={`card p-4 border ${getScoreColor(readinessData.resume_pct)} transition-transform hover:-translate-y-1`}>
            <div className="flex justify-between items-start mb-2">
              <FileText size={24} className="opacity-80" />
              <span className="text-2xl font-bold">{readinessData.resume_pct}%</span>
            </div>
            <h3 className="font-semibold mb-1 text-ink">Resume Score</h3>
            <p className="text-xs opacity-70 text-ink/80">ATS compatibility & keywords</p>
          </div>

          <div className={`card p-4 border ${getScoreColor(readinessData.interview_pct)} transition-transform hover:-translate-y-1`}>
            <div className="flex justify-between items-start mb-2">
              <Target size={24} className="opacity-80" />
              <span className="text-2xl font-bold">{readinessData.interview_pct}%</span>
            </div>
            <h3 className="font-semibold mb-1 text-ink">Mock Interview</h3>
            <p className="text-xs opacity-70 text-ink/80">Communication & relevance</p>
          </div>

          <div className={`card p-4 border ${getScoreColor(readinessData.gd_pct)} transition-transform hover:-translate-y-1`}>
            <div className="flex justify-between items-start mb-2">
              <MessageSquare size={24} className="opacity-80" />
              <span className="text-2xl font-bold">{readinessData.gd_pct}%</span>
            </div>
            <h3 className="font-semibold mb-1 text-ink">GD Performance</h3>
            <p className="text-xs opacity-70 text-ink/80">Logic & participation</p>
          </div>

          <div className={`card p-4 border ${getScoreColor(readinessData.aptitude_pct)} transition-transform hover:-translate-y-1`}>
            <div className="flex justify-between items-start mb-2">
              <BrainCircuit size={24} className="opacity-80" />
              <span className="text-2xl font-bold">{readinessData.aptitude_pct}%</span>
            </div>
            <h3 className="font-semibold mb-1 text-ink">Aptitude Score</h3>
            <p className="text-xs opacity-70 text-ink/80">Quant, Logical & Verbal</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card">
          <div className="flex items-center justify-between mb-4 border-b border-border pb-4">
            <h2 className="text-lg font-bold text-ink">Upcoming Placement Drives</h2>
            <Link to="/student/drives" className="text-sm font-medium text-primary hover:text-primary-dark">
              View all
            </Link>
          </div>
          
          {drives.length === 0 ? (
            <div className="text-center py-8 text-ink/50">
              <Briefcase size={32} className="mx-auto mb-2 opacity-50" />
              <p>No active drives found.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {drives.map((drive) => (
                <div key={drive.id} className="flex items-start justify-between p-4 rounded-lg bg-surface-secondary border border-border/50 hover:border-primary/30 transition-colors">
                  <div>
                    <h4 className="font-semibold text-ink">{drive.title}</h4>
                    <p className="text-sm font-medium text-primary mt-1">₹{drive.company?.package_lpa} LPA</p>
                    <p className="text-xs text-ink/60 mt-1">
                      Deadline: {drive.deadline ? new Date(drive.deadline).toLocaleDateString() : 'TBA'}
                    </p>
                  </div>
                  <Link to="/student/drives" className="btn bg-surface text-ink text-xs py-1.5 px-3 border border-border hover:border-primary">
                    Details
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <h2 className="text-lg font-bold text-ink mb-4 border-b border-border pb-4">Practice Hub</h2>
          <div className="grid grid-cols-1 gap-3">
            <Link to="/student/resume" className="flex items-center p-3 rounded-lg hover:bg-surface-secondary border border-transparent hover:border-border transition-all">
              <div className="w-10 h-10 rounded-lg bg-primary-50 text-primary flex items-center justify-center mr-4">
                <FileText size={20} />
              </div>
              <div>
                <h4 className="font-medium text-ink">Resume Analyzer</h4>
                <p className="text-xs text-ink/60">Get instant ATS feedback</p>
              </div>
            </Link>
            
            <Link to="/student/interview" className="flex items-center p-3 rounded-lg hover:bg-surface-secondary border border-transparent hover:border-border transition-all">
              <div className="w-10 h-10 rounded-lg bg-secondary-50 text-secondary flex items-center justify-center mr-4">
                <Target size={20} />
              </div>
              <div>
                <h4 className="font-medium text-ink">Mock Interview</h4>
                <p className="text-xs text-ink/60">Practice with AI interviewer</p>
              </div>
            </Link>
            
            <Link to="/student/aptitude" className="flex items-center p-3 rounded-lg hover:bg-surface-secondary border border-transparent hover:border-border transition-all">
              <div className="w-10 h-10 rounded-lg bg-alert-light text-alert flex items-center justify-center mr-4">
                <BrainCircuit size={20} />
              </div>
              <div>
                <h4 className="font-medium text-ink">Aptitude Tests</h4>
                <p className="text-xs text-ink/60">Solve quantitative & logical problems</p>
              </div>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default StudentDashboard;
