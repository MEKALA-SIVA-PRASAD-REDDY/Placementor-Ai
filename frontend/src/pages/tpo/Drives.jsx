import { useState, useEffect } from 'react';
import client from '../../api/client';
import { Briefcase, Plus, Users, Edit2 } from 'lucide-react';

const TPODrives = () => {
  const [drives, setDrives] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingDriveId, setEditingDriveId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [formData, setFormData] = useState({
    company_id: '',
    title: '',
    description: '',
    min_cgpa: '7.0',
    deadline: '',
    status: 'active',
  });

  const [applicantsModal, setApplicantsModal] = useState(null);
  const [applicants, setApplicants] = useState([]);
  const [loadingApplicants, setLoadingApplicants] = useState(false);

  const fetchData = async () => {
    try {
      const [drivesRes, companiesRes] = await Promise.all([
        client.get('/drives'),
        client.get('/companies'),
      ]);
      setDrives(drivesRes.data);
      setCompanies(companiesRes.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- updates follow the async request.
    fetchData();
  }, []);

  const openCreateForm = () => {
    setEditingDriveId(null);
    setFormData({
      company_id: companies[0]?.id ? String(companies[0].id) : '',
      title: '',
      description: '',
      min_cgpa: '7.0',
      deadline: '',
      status: 'active',
    });
    setFormError('');
    setShowForm(true);
  };

  const openEditForm = (drive) => {
    setEditingDriveId(drive.id);
    setFormData({
      company_id: String(drive.company_id || ''),
      title: drive.title || '',
      description: drive.description || '',
      min_cgpa: drive.eligibility_criteria?.min_cgpa ?? '',
      deadline: drive.deadline ? String(drive.deadline).slice(0, 10) : '',
      status: drive.status || 'active',
    });
    setFormError('');
    setShowForm(true);
  };

  const handleSaveDrive = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const payload = {
        company_id: Number(formData.company_id),
        title: formData.title.trim(),
        description: formData.description.trim() || null,
        eligibility_criteria: {
          min_cgpa: formData.min_cgpa ? Number(formData.min_cgpa) : 0,
        },
        deadline: formData.deadline ? new Date(`${formData.deadline}T23:59:59`).toISOString() : null,
        status: formData.status,
      };
      if (editingDriveId) {
        const res = await client.put(`/drives/${editingDriveId}`, payload);
        setDrives((curr) => curr.map((d) => (d.id === editingDriveId ? res.data : d)));
      } else {
        const res = await client.post('/drives', payload);
        setDrives((curr) => [res.data, ...curr]);
      }
      setShowForm(false);
    } catch (err) {
      setFormError(err.response?.data?.detail || 'Unable to save placement drive.');
    } finally {
      setSaving(false);
    }
  };

  const openApplicants = async (drive) => {
    setApplicantsModal(drive);
    setLoadingApplicants(true);
    try {
      const res = await client.get(`/drives/${drive.id}/registrations`);
      setApplicants(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingApplicants(false);
    }
  };

  const updateApplicantStatus = async (regId, newStatus) => {
    try {
      await client.put(`/drives/registrations/${regId}/status`, { status: newStatus });
      setApplicants((curr) => curr.map((a) => (a.id === regId ? { ...a, status: newStatus } : a)));
    } catch (err) {
      console.error(err);
    }
  };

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
        <button type="button" className="btn btn-primary whitespace-nowrap" onClick={openCreateForm}>
          <Plus size={18} className="mr-2" /> Create Drive
        </button>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && setShowForm(false)}>
          <div className="card w-full max-w-xl" role="dialog" aria-modal="true">
            <div className="flex items-center justify-between border-b border-border pb-4 mb-4">
              <h2 className="text-xl font-bold text-ink">{editingDriveId ? 'Edit Drive' : 'Create Placement Drive'}</h2>
              <button type="button" className="text-2xl text-ink/50 hover:text-ink" onClick={() => setShowForm(false)}>&times;</button>
            </div>
            <form onSubmit={handleSaveDrive} className="space-y-4">
              <label className="block text-sm font-medium text-ink">
                Company
                <select
                  className="input mt-1 w-full"
                  required
                  value={formData.company_id}
                  onChange={(e) => setFormData({ ...formData, company_id: e.target.value })}
                >
                  <option value="">Select company...</option>
                  {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              <label className="block text-sm font-medium text-ink">
                Drive Title
                <input
                  className="input mt-1 w-full"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="e.g. Software Engineer - 2026"
                />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="text-sm font-medium text-ink">
                  Min CGPA
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="10"
                    className="input mt-1 w-full"
                    value={formData.min_cgpa}
                    onChange={(e) => setFormData({ ...formData, min_cgpa: e.target.value })}
                  />
                </label>
                <label className="text-sm font-medium text-ink">
                  Deadline
                  <input
                    type="date"
                    className="input mt-1 w-full"
                    value={formData.deadline}
                    onChange={(e) => setFormData({ ...formData, deadline: e.target.value })}
                  />
                </label>
                <label className="text-sm font-medium text-ink">
                  Status
                  <select
                    className="input mt-1 w-full"
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  >
                    <option value="active">Active</option>
                    <option value="upcoming">Upcoming</option>
                    <option value="completed">Completed</option>
                  </select>
                </label>
              </div>
              <label className="block text-sm font-medium text-ink">
                Description
                <textarea
                  rows={3}
                  className="input mt-1 w-full"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                />
              </label>
              {formError && <p className="text-sm text-alert">{formError}</p>}
              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : editingDriveId ? 'Update Drive' : 'Create Drive'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {applicantsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && setApplicantsModal(null)}>
          <div className="card w-full max-w-2xl max-h-[80vh] overflow-y-auto" role="dialog" aria-modal="true">
            <div className="flex items-center justify-between border-b border-border pb-4 mb-4">
              <div>
                <h2 className="text-xl font-bold text-ink">Applicants — {applicantsModal.title}</h2>
                <p className="text-sm text-ink/60">{applicantsModal.company?.name}</p>
              </div>
              <button type="button" className="text-2xl text-ink/50 hover:text-ink" onClick={() => setApplicantsModal(null)}>&times;</button>
            </div>
            {loadingApplicants ? (
              <p className="text-sm text-ink/60 py-6 text-center">Loading applicants...</p>
            ) : applicants.length === 0 ? (
              <p className="text-sm text-ink/60 py-6 text-center">No students have registered for this drive yet.</p>
            ) : (
              <div className="divide-y divide-border">
                {applicants.map((app) => (
                  <div key={app.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="font-medium text-ink">{app.student_name} ({app.student_roll_no || 'N/A'})</p>
                      <p className="text-xs text-ink/60">{app.student_branch} · CGPA: {app.student_cgpa ?? 'N/A'}</p>
                    </div>
                    <select
                      className="input w-40 py-1.5 text-xs"
                      value={app.status}
                      onChange={(e) => updateApplicantStatus(app.id, e.target.value)}
                    >
                      <option value="applied">Applied</option>
                      <option value="shortlisted">Shortlisted</option>
                      <option value="selected">Selected</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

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
                    <button
                      type="button"
                      className="p-2 text-ink/50 hover:text-primary transition-colors rounded-lg hover:bg-primary-50"
                      title="View Applicants"
                      onClick={() => openApplicants(drive)}
                    >
                      <Users size={16} />
                    </button>
                    <button
                      type="button"
                      className="p-2 text-ink/50 hover:text-primary transition-colors rounded-lg hover:bg-primary-50"
                      title="Edit Drive"
                      onClick={() => openEditForm(drive)}
                    >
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
