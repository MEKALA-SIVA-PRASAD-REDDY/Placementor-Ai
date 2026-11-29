import { useState, useEffect } from 'react';
import client from '../../api/client';
import { Briefcase, Building2, Calendar, CheckCircle2 } from 'lucide-react';

const StudentDrives = () => {
  const [drives, setDrives] = useState([]);
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(null);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const fetchDrives = async () => {
    try {
      const res = await client.get('/drives/eligible');
      setDrives(res.data);
    } catch {
      try {
        const fallback = await client.get('/drives?status=active');
        setDrives(fallback.data);
      } catch (err) {
        console.error(err);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- updates follow the async request.
    fetchDrives();
  }, []);

  const handleApply = async (driveId) => {
    setApplying(driveId);
    setFeedback({ type: '', message: '' });
    try {
      await client.post('/drives/register', { drive_id: driveId });
      setFeedback({ type: 'success', message: 'Successfully registered for the placement drive.' });
      await fetchDrives();
    } catch (err) {
      setFeedback({ type: 'error', message: err.response?.data?.detail || 'Failed to apply for this drive.' });
    } finally {
      setApplying(null);
    }
  };

  if (loading) return <div className="animate-pulse-soft">Loading...</div>;

  return (
    <div className="space-y-6 animate-fade-in max-w-5xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-ink tracking-tight flex items-center gap-2">
          <Briefcase className="text-primary" /> Placement Drives
        </h1>
        <p className="text-ink/60">Explore and apply to active campus placement opportunities.</p>
      </div>

      {feedback.message && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`rounded-lg border p-3 text-sm ${
            feedback.type === 'error'
              ? 'border-alert/30 bg-alert-light text-alert-dark'
              : 'border-success/30 bg-success/10 text-success-dark'
          }`}
        >
          {feedback.message}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {drives.length === 0 ? (
          <div className="col-span-full card py-12 text-center text-ink/50">
            <Building2 size={48} className="mx-auto mb-4 opacity-50 text-ink/30" />
            <h3 className="text-lg font-bold text-ink mb-1">No Active Drives</h3>
            <p>There are no active placement drives at the moment.</p>
          </div>
        ) : (
          drives.map((drive) => (
            <div key={drive.id} className="card flex flex-col h-full border-border hover:border-primary/30 transition-colors group">
              <div className="flex items-start justify-between mb-4">
                <div className="w-12 h-12 rounded-xl bg-surface-secondary flex items-center justify-center text-ink/50 border border-border">
                  <Building2 size={24} />
                </div>
                <span className="badge badge-primary">{drive.status}</span>
              </div>

              <h3 className="text-lg font-bold text-ink leading-tight mb-1 group-hover:text-primary transition-colors">{drive.title}</h3>
              <p className="text-sm font-medium text-ink/70 mb-4">{drive.company?.name}</p>

              <div className="space-y-2 mb-6 flex-1">
                <div className="flex items-center text-sm text-ink/60">
                  <Briefcase size={16} className="mr-2 opacity-70" />
                  <span>₹{drive.company?.package_lpa} LPA</span>
                </div>
                <div className="flex items-center text-sm text-ink/60">
                  <Calendar size={16} className="mr-2 opacity-70" />
                  <span>Deadline: {drive.deadline ? new Date(drive.deadline).toLocaleDateString() : 'TBA'}</span>
                </div>
                {drive.eligibility_criteria?.min_cgpa && (
                  <div className="flex items-center text-sm text-ink/60">
                    <CheckCircle2 size={16} className="mr-2 opacity-70" />
                    <span>Min CGPA: {drive.eligibility_criteria.min_cgpa}</span>
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-border mt-auto">
                {drive.already_registered ? (
                  <button type="button" className="btn btn-secondary w-full" disabled>
                    Applied ({drive.registration_status || 'applied'})
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary w-full"
                    onClick={() => handleApply(drive.id)}
                    disabled={applying === drive.id || drive.eligible === false}
                  >
                    {applying === drive.id
                      ? 'Applying...'
                      : drive.eligible === false
                      ? 'Not Eligible'
                      : 'Apply Now'}
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default StudentDrives;
