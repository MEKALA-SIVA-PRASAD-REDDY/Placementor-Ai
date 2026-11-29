import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import client from '../../api/client';
import { User, FileText, Settings } from 'lucide-react';

const Profile = () => {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ roll_no: '', branch: '', cgpa: '', phone: '' });

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const res = await client.get('/students/me');
        setProfile(res.data);
        setForm({
          roll_no: res.data.roll_no || '',
          branch: res.data.branch || '',
          cgpa: res.data.cgpa ?? '',
          phone: res.data.phone || '',
        });
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await client.put('/students/me', {
        roll_no: form.roll_no.trim() || null,
        branch: form.branch.trim() || null,
        cgpa: form.cgpa === '' ? null : Number(form.cgpa),
        phone: form.phone.trim() || null,
      });
      setProfile((prev) => ({ ...prev, ...res.data }));
      setEditing(false);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="animate-pulse-soft">Loading...</div>;

  if (!profile) return <div>Failed to load profile.</div>;

  return (
    <div className="space-y-6 animate-fade-in max-w-4xl mx-auto">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-ink tracking-tight flex items-center gap-2">
          <User className="text-primary" /> My Profile
        </h1>
        <button
          type="button"
          className="btn bg-surface-secondary text-ink hover:bg-border btn-sm"
          onClick={() => setEditing((v) => !v)}
        >
          <Settings size={16} className="mr-2" /> {editing ? 'Cancel' : 'Edit Profile'}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-1 space-y-6">
          <div className="card text-center">
            <div className="w-24 h-24 rounded-full bg-primary-100 text-primary-dark text-3xl font-bold flex items-center justify-center mx-auto mb-4 border-4 border-surface shadow-sm">
              {profile.user?.name?.charAt(0)}
            </div>
            <h2 className="text-xl font-bold text-ink">{profile.user?.name}</h2>
            <p className="text-ink/60">{profile.roll_no || 'Roll Number Not Set'}</p>
            <div className="mt-4 flex justify-center">
              <span className="badge badge-primary">{profile.branch || 'Branch Not Set'}</span>
            </div>
          </div>
        </div>

        <div className="md:col-span-2 space-y-6">
          <div className="card">
            <h3 className="text-lg font-bold text-ink mb-4 border-b border-border pb-2">Academic Details</h3>
            {editing ? (
              <form onSubmit={handleSave} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="text-sm font-medium text-ink">
                    Roll Number
                    <input
                      className="input mt-1 w-full"
                      value={form.roll_no}
                      onChange={(e) => setForm({ ...form, roll_no: e.target.value })}
                    />
                  </label>
                  <label className="text-sm font-medium text-ink">
                    Branch
                    <select
                      className="input mt-1 w-full"
                      value={form.branch}
                      onChange={(e) => setForm({ ...form, branch: e.target.value })}
                    >
                      <option value="">Select branch...</option>
                      <option value="Computer Science">Computer Science</option>
                      <option value="Information Technology">Information Technology</option>
                      <option value="Electronics">Electronics</option>
                      <option value="Mechanical">Mechanical</option>
                      <option value="Civil">Civil</option>
                      <option value="MBA">MBA</option>
                    </select>
                  </label>
                  <label className="text-sm font-medium text-ink">
                    CGPA
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="10"
                      className="input mt-1 w-full"
                      value={form.cgpa}
                      onChange={(e) => setForm({ ...form, cgpa: e.target.value })}
                    />
                  </label>
                  <label className="text-sm font-medium text-ink">
                    Phone Number
                    <input
                      className="input mt-1 w-full"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    />
                  </label>
                </div>
                {error && <p className="text-sm text-alert">{error}</p>}
                <div className="flex justify-end gap-2">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditing(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                    {saving ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="text-xs font-bold text-ink/50 uppercase block mb-1">CGPA</span>
                  <span className="text-lg font-medium text-ink">{profile.cgpa || 'N/A'}</span>
                </div>
                <div>
                  <span className="text-xs font-bold text-ink/50 uppercase block mb-1">Phone Number</span>
                  <span className="text-lg font-medium text-ink">{profile.phone || 'N/A'}</span>
                </div>
                <div className="col-span-2">
                  <span className="text-xs font-bold text-ink/50 uppercase block mb-1">Email Address</span>
                  <span className="text-lg font-medium text-ink">{profile.user?.email}</span>
                </div>
              </div>
            )}
          </div>

          <div className="card">
            <h3 className="text-lg font-bold text-ink mb-4 border-b border-border pb-2">Documents</h3>
            {profile.resume_url ? (
              <div className="flex items-center justify-between p-4 bg-surface-secondary rounded-lg border border-border">
                <div className="flex items-center gap-3">
                  <FileText className="text-primary" size={24} />
                  <div>
                    <p className="font-medium text-ink text-sm">{profile.resume_url}</p>
                    <p className="text-xs text-ink/50">Uploaded via Resume Analyzer</p>
                  </div>
                </div>
                <Link to="/student/resume" className="text-sm font-medium text-primary hover:underline">
                  Analyze Again
                </Link>
              </div>
            ) : (
              <div className="text-center p-6 bg-surface-secondary border border-border border-dashed rounded-lg">
                <FileText className="mx-auto mb-2 text-ink/30" size={32} />
                <p className="text-sm text-ink/60 mb-2">No resume uploaded yet.</p>
                <Link to="/student/resume" className="text-primary font-medium text-sm hover:underline">
                  Upload Resume
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Profile;
