import { useState, useEffect } from 'react';
import client from '../../api/client';
import { BarChart3, TrendingUp, Users, Building2, Briefcase } from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  LineChart, Line
} from 'recharts';

const TPOReports = () => {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const res = await client.get('/reports/dashboard-stats');
        setStats(res.data);
      } catch (err) {
        console.error(err);
        setError('Unable to load report summary.');
      } finally {
        setLoading(false);
      }
    };
    fetchStats();
  }, []);

  if (loading) return <div className="animate-pulse-soft">Loading...</div>;

  // Mock data for charts since backend doesn't have detailed timeseries analytics endpoint yet
  const placementTrends = [
    { name: 'CS', placed: 85, total: 120 },
    { name: 'IT', placed: 75, total: 100 },
    { name: 'EC', placed: 50, total: 90 },
    { name: 'ME', placed: 30, total: 80 },
  ];

  const readinessAverages = [
    { name: 'CS', score: 82 },
    { name: 'IT', score: 78 },
    { name: 'EC', score: 71 },
    { name: 'ME', score: 65 },
  ];

  return (
    <div className="space-y-6 animate-fade-in max-w-6xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-ink tracking-tight flex items-center gap-2">
          <BarChart3 className="text-primary" /> Reports & Analytics
        </h1>
        <p className="text-ink/60">Detailed analytics on student placements and AI readiness scores.</p>
      </div>

      {error && <p className="text-sm text-alert" role="alert">{error}</p>}
      {stats && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: 'Total Students', value: stats.total_students, icon: Users },
            { label: 'Companies Visited', value: stats.total_companies, icon: Building2 },
            { label: 'Active Drives', value: stats.active_drives, icon: Briefcase },
            { label: 'Placement Rate', value: `${stats.placement_rate}%`, icon: TrendingUp },
          ].map(({ label, value, icon: Icon }) => (
            <div key={label} className="card flex items-center gap-4">
              <Icon className="text-primary" size={24} />
              <div>
                <p className="text-sm text-ink/60">{label}</p>
                <p className="text-xl font-bold text-ink">{value}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card h-96">
          <h3 className="font-bold text-ink mb-6">Placement by Branch</h3>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={placementTrends} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} />
              <YAxis axisLine={false} tickLine={false} />
              <Tooltip cursor={{ fill: '#F7F8FA' }} contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
              <Legend />
              <Bar dataKey="total" name="Total Students" fill="#94A3B8" radius={[4, 4, 0, 0]} />
              <Bar dataKey="placed" name="Placed Students" fill="#7C3AED" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="card h-96">
          <h3 className="font-bold text-ink mb-6">Average AI Readiness Score by Branch</h3>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={readinessAverages} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} />
              <YAxis domain={[0, 100]} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
              <Line type="monotone" dataKey="score" name="Avg Score (%)" stroke="#10B981" strokeWidth={3} dot={{ r: 6, fill: '#10B981', strokeWidth: 2, stroke: '#fff' }} activeDot={{ r: 8 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};

export default TPOReports;
