import { useState, useEffect } from 'react';
import { useAuth } from '../../hooks/useAuth';
import client from '../../api/client';
import { 
  Building2, 
  Users, 
  Briefcase, 
  CheckCircle2, 
  FileText
} from 'lucide-react';
import { Link } from 'react-router-dom';

const TPODashboard = () => {
  const { user } = useAuth();
  const [stats, setStats] = useState({
    companies_count: 0,
    drives_count: 0,
    students_count: 0,
    placements_count: 0
  });
  const [recentDrives, setRecentDrives] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        const [statsRes, drivesRes] = await Promise.all([
          client.get('/reports/dashboard-stats'),
          client.get('/drives?status=active')
        ]);
        setStats(statsRes.data);
        setRecentDrives(drivesRes.data.slice(0, 5));
      } catch (err) {
        console.error("Failed to fetch TPO dashboard data", err);
      } finally {
        setLoading(false);
      }
    };
    fetchDashboardData();
  }, []);

  if (loading) {
    return <div className="animate-pulse-soft">Loading dashboard...</div>;
  }

  const statCards = [
    { name: 'Total Students', value: stats.total_students, icon: Users, color: 'text-primary', bg: 'bg-primary-50' },
    { name: 'Companies Visited', value: stats.total_companies, icon: Building2, color: 'text-secondary', bg: 'bg-secondary-50' },
    { name: 'Active Drives', value: stats.active_drives, icon: Briefcase, color: 'text-alert', bg: 'bg-alert-light' },
    { name: 'Total Placements', value: stats.selected_count, icon: CheckCircle2, color: 'text-success', bg: 'bg-success/10' },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-ink tracking-tight">Welcome, {user?.name}</h1>
        <p className="text-ink/60">Here's what's happening with campus placements today.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {statCards.map((stat, idx) => (
          <div key={idx} className="card flex items-center p-6 gap-4">
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${stat.bg} ${stat.color}`}>
              <stat.icon size={24} />
            </div>
            <div>
              <p className="text-sm font-medium text-ink/60">{stat.name}</p>
              <h3 className="text-2xl font-bold text-ink">{stat.value}</h3>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="card">
            <div className="flex items-center justify-between mb-4 border-b border-border pb-4">
              <h2 className="text-lg font-bold text-ink">Active Placement Drives</h2>
              <Link to="/tpo/drives" className="text-sm font-medium text-primary hover:text-primary-dark">
                View all
              </Link>
            </div>
            
            {recentDrives.length === 0 ? (
              <div className="text-center py-8 text-ink/50">
                <Briefcase size={32} className="mx-auto mb-2 opacity-50" />
                <p>No active drives found.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {recentDrives.map((drive) => (
                  <div key={drive.id} className="flex items-center justify-between p-4 rounded-lg bg-surface-secondary">
                    <div>
                      <h4 className="font-semibold text-ink">{drive.title}</h4>
                      <p className="text-sm text-ink/60">{drive.company?.name || 'Company Name'}</p>
                    </div>
                    <div className="text-right">
                      <span className="badge badge-primary">{drive.status}</span>
                      <p className="text-xs text-ink/50 mt-1">Deadline: {new Date(drive.deadline).toLocaleDateString()}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div className="card">
            <h2 className="text-lg font-bold text-ink mb-4 border-b border-border pb-4">Quick Actions</h2>
            <div className="space-y-2">
              <Link to="/tpo/companies" className="btn btn-primary w-full justify-start">
                <Building2 size={18} className="mr-2" /> Add New Company
              </Link>
              <Link to="/tpo/drives" className="btn bg-surface-secondary text-ink hover:bg-border w-full justify-start">
                <Briefcase size={18} className="mr-2" /> Create Placement Drive
              </Link>
              <Link to="/tpo/reports" className="btn bg-surface-secondary text-ink hover:bg-border w-full justify-start">
                <FileText size={18} className="mr-2" /> Generate Report
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TPODashboard;
