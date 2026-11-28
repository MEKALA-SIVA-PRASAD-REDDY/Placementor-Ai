import { useState, useEffect } from 'react';
import client from '../../api/client';
import { User, FileText, Settings } from 'lucide-react';

const Profile = () => {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const res = await client.get('/students/me');
        setProfile(res.data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, []);

  if (loading) return <div className="animate-pulse-soft">Loading...</div>;

  if (!profile) return <div>Failed to load profile.</div>;

  return (
    <div className="space-y-6 animate-fade-in max-w-4xl mx-auto">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-ink tracking-tight flex items-center gap-2">
          <User className="text-primary" /> My Profile
        </h1>
        <button className="btn bg-surface-secondary text-ink hover:bg-border btn-sm">
          <Settings size={16} className="mr-2" /> Edit Profile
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
          </div>

          <div className="card">
            <h3 className="text-lg font-bold text-ink mb-4 border-b border-border pb-2">Documents</h3>
            {profile.resume_url ? (
              <div className="flex items-center justify-between p-4 bg-surface-secondary rounded-lg border border-border">
                <div className="flex items-center gap-3">
                  <FileText className="text-primary" size={24} />
                  <div>
                    <p className="font-medium text-ink text-sm">Resume.pdf</p>
                    <p className="text-xs text-ink/50">Uploaded via Resume Analyzer</p>
                  </div>
                </div>
                <button className="text-sm font-medium text-primary hover:underline">View</button>
              </div>
            ) : (
              <div className="text-center p-6 bg-surface-secondary border border-border border-dashed rounded-lg">
                <FileText className="mx-auto mb-2 text-ink/30" size={32} />
                <p className="text-sm text-ink/60 mb-2">No resume uploaded yet.</p>
                <button className="text-primary font-medium text-sm hover:underline">Upload Resume</button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Profile;
