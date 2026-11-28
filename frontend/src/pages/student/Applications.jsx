import { useState, useEffect } from 'react';
import client from '../../api/client';
import { FileText, Building2, CheckCircle2, XCircle, Clock } from 'lucide-react';
import { Link } from 'react-router-dom';

const Applications = () => {
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchApplications = async () => {
      try {
        const res = await client.get('/students/me/applications');
        setApplications(res.data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchApplications();
  }, []);

  const getStatusBadge = (status) => {
    switch (status.toLowerCase()) {
      case 'applied':
        return <span className="badge bg-surface-secondary text-ink/80 border-border flex items-center gap-1"><Clock size={12}/> Applied</span>;
      case 'shortlisted':
        return <span className="badge bg-primary-50 text-primary-dark border-primary/20 flex items-center gap-1"><CheckCircle2 size={12}/> Shortlisted</span>;
      case 'selected':
        return <span className="badge bg-success/10 text-success-dark border-success/20 flex items-center gap-1"><CheckCircle2 size={12}/> Selected</span>;
      case 'rejected':
        return <span className="badge bg-alert-light text-alert-dark border-alert/20 flex items-center gap-1"><XCircle size={12}/> Rejected</span>;
      default:
        return <span className="badge">{status}</span>;
    }
  };

  if (loading) return <div className="animate-pulse-soft">Loading...</div>;

  return (
    <div className="space-y-6 animate-fade-in max-w-5xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-ink tracking-tight flex items-center gap-2">
          <FileText className="text-primary" /> My Applications
        </h1>
        <p className="text-ink/60">Track the status of your placement drive applications.</p>
      </div>

      <div className="card !p-0 overflow-hidden">
        {applications.length === 0 ? (
          <div className="py-12 text-center text-ink/50">
            <FileText size={48} className="mx-auto mb-4 opacity-50 text-ink/30" />
            <h3 className="text-lg font-bold text-ink mb-1">No Applications Yet</h3>
            <p className="mb-4">You haven't applied to any placement drives.</p>
            <Link to="/student/drives" className="btn btn-primary btn-sm">Browse Drives</Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface-secondary text-ink/60 font-medium">
                <tr>
                  <th className="px-6 py-4 rounded-tl-lg">Company</th>
                  <th className="px-6 py-4">Role</th>
                  <th className="px-6 py-4">Applied On</th>
                  <th className="px-6 py-4">Current Round</th>
                  <th className="px-6 py-4 rounded-tr-lg">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {applications.map((app) => (
                  <tr key={app.id} className="hover:bg-surface-secondary/50 transition-colors">
                    <td className="px-6 py-4 font-medium text-ink flex items-center gap-3">
                      <div className="w-8 h-8 rounded bg-primary/10 text-primary flex items-center justify-center shrink-0">
                        <Building2 size={16} />
                      </div>
                      {app.drive?.company?.name || 'Unknown'}
                    </td>
                    <td className="px-6 py-4">{app.drive?.title || 'Unknown Role'}</td>
                    <td className="px-6 py-4 text-ink/60">
                      {new Date(app.applied_at).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4">
                      {app.current_round || '-'}
                    </td>
                    <td className="px-6 py-4">
                      {getStatusBadge(app.status)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default Applications;
