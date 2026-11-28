import { useState, useEffect } from 'react';
import client from '../../api/client';
import { Briefcase, Plus, Users, Edit2 } from 'lucide-react';

const TPODrives = () => {
  const [drives, setDrives] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchDrives = async () => {
    try {
      const res = await client.get('/drives');
      setDrives(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- updates follow the async request.
    fetchDrives();
  }, []);

  const getStatusBadge = (status) => {
    switch (status.toLowerCase()) {
      case 'active': return <span className="badge badge-primary">Active</span>;
      case 'upcoming': return <span className="badge bg-secondary-50 text-secondary-dark border-secondary/20">Upcoming</span>;
      case 'completed': return <span className="badge bg-success/10 text-success-dark border-success/20">Completed</span>;
      default: return <span className="badge">{status}</span>;
    }
  };

  if (loading) return <div className="animate-pulse-soft">Loading...</div>;

  return (
    <div className="space-y-6 animate-fade-in max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink tracking-tight flex items-center gap-2">
            <Briefcase className="text-primary" /> Placement Drives
          </h1>
          <p className="text-ink/60">Manage recruitment drives, rounds, and applicants.</p>
        </div>
        <button className="btn btn-primary whitespace-nowrap">
          <Plus size={18} className="mr-2" /> Create Drive
        </button>
      </div>

      <div className="card !p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-secondary text-ink/60 font-medium">
              <tr>
                <th className="px-6 py-4 rounded-tl-lg">Drive Title</th>
                <th className="px-6 py-4">Company</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4">Deadline</th>
                <th className="px-6 py-4 text-right rounded-tr-lg">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {drives.map((drive) => (
                <tr key={drive.id} className="hover:bg-surface-secondary/50 transition-colors">
                  <td className="px-6 py-4">
                    <div className="font-medium text-ink">{drive.title}</div>
                    <div className="text-xs text-ink/50 mt-0.5">Min CGPA: {drive.eligibility_criteria?.min_cgpa || 'None'}</div>
                  </td>
                  <td className="px-6 py-4 font-medium">
                    {drive.company?.name || 'Unknown'}
                  </td>
                  <td className="px-6 py-4">
                    {getStatusBadge(drive.status)}
                  </td>
                  <td className="px-6 py-4 text-ink/60">
                    {drive.deadline ? new Date(drive.deadline).toLocaleDateString() : '-'}
                  </td>
                  <td className="px-6 py-4 text-right space-x-2">
                    <button className="p-2 text-ink/50 hover:text-primary transition-colors rounded-lg hover:bg-primary-50" title="View Applicants">
                      <Users size={16} />
                    </button>
                    <button className="p-2 text-ink/50 hover:text-primary transition-colors rounded-lg hover:bg-primary-50">
                      <Edit2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
              {drives.length === 0 && (
                <tr>
                  <td colSpan="5" className="px-6 py-8 text-center text-ink/50">
                    No drives found. Click "Create Drive" to add one.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default TPODrives;
