import { useState, useEffect } from 'react';
import client from '../../api/client';
import { BarChart3, TrendingUp, Users, Building2, Briefcase } from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  LineChart, Line
} from 'recharts';

const TPOReports = () => {
  const [stats, setStats] = useState(null);
  const [branchData, setBranchData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchReports = async () => {
      try {
        const [statsRes, branchRes] = await Promise.all([
          client.get('/reports/dashboard-stats'),
          client.get('/reports/placement-by-branch'),
        ]);
        setStats(statsRes.data);
        setBranchData(
          branchRes.data.map((item) => ({
            name: item.branch,
            total: item.total_students,
            placed: item.placed,
            score: item.avg_readiness ?? 0,
          }))
        );
      } catch (err) {
        console.error(err);
        setError('Unable to load report summary.');
      } finally {
        setLoading(false);
      }
    };
    fetchReports();
  }, []);

  if (loading) return <div className="animate-pulse-soft">Loading...</div>;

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
        <div className="card">
          <h3 className="font-bold text-ink mb-4">Placement by Branch</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={branchData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgb(var(--color-border))" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: 'rgb(var(--color-ink) / 0.65)', fontSize: 12 }} />
                <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: 'rgb(var(--color-ink) / 0.65)', fontSize: 12 }} />
                <Tooltip cursor={{ fill: 'rgb(var(--color-ink) / 0.06)' }} contentStyle={{ backgroundColor: 'rgb(var(--color-surface))', color: 'rgb(var(--color-ink))', borderRadius: '8px', border: '1px solid rgb(var(--color-border))', boxShadow: '0 4px 12px rgb(0 0 0 / 0.15)' }} />
                <Legend />
                <Bar dataKey="total" name="Total Students" fill="#94A3B8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="placed" name="Placed Students" fill="#2451B8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <h3 className="font-bold text-ink mb-4">Average AI Readiness Score by Branch</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={branchData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgb(var(--color-border))" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: 'rgb(var(--color-ink) / 0.65)', fontSize: 12 }} />
                <YAxis domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fill: 'rgb(var(--color-ink) / 0.65)', fontSize: 12 }} />
                <Tooltip contentStyle={{ backgroundColor: 'rgb(var(--color-surface))', color: 'rgb(var(--color-ink))', borderRadius: '8px', border: '1px solid rgb(var(--color-border))', boxShadow: '0 4px 12px rgb(0 0 0 / 0.15)' }} />
                <Line type="monotone" dataKey="score" name="Avg Score (%)" stroke="#10B981" strokeWidth={3} dot={{ r: 6, fill: '#10B981', strokeWidth: 2, stroke: '#fff' }} activeDot={{ r: 8 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TPOReports;
