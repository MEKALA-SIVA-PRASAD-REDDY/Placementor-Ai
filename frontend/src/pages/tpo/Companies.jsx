import { useState, useEffect } from 'react';
import client from '../../api/client';
import { Building2, Plus, Edit2, Trash2 } from 'lucide-react';

const TPOCompanies = () => {
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingCompanyId, setEditingCompanyId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    package_lpa: '',
    visit_date: '',
    website: '',
  });

  const fetchCompanies = async () => {
    try {
      const res = await client.get('/companies');
      setCompanies(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- updates follow the async request.
    fetchCompanies();
  }, []);

  const handleFormChange = (event) => {
    const { name, value } = event.target;
    setFormData((current) => ({ ...current, [name]: value }));
  };

  const openCreateForm = () => {
    setEditingCompanyId(null);
    setFormData({ name: '', description: '', package_lpa: '', visit_date: '', website: '' });
    setFormError('');
    setShowForm(true);
  };

  const openEditForm = (company) => {
    setEditingCompanyId(company.id);
    setFormData({
      name: company.name || '',
      description: company.description || '',
      package_lpa: company.package_lpa ?? '',
      visit_date: company.visit_date ? String(company.visit_date).slice(0, 10) : '',
      website: company.website || '',
    });
    setFormError('');
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingCompanyId(null);
    setFormError('');
    setFormData({ name: '', description: '', package_lpa: '', visit_date: '', website: '' });
  };

  const handleSaveCompany = async (event) => {
    event.preventDefault();
    setSaving(true);
    setFormError('');

    try {
      const payload = {
        name: formData.name.trim(),
        description: formData.description.trim() || null,
        package_lpa: formData.package_lpa !== '' ? Number(formData.package_lpa) : null,
        visit_date: formData.visit_date || null,
        website: formData.website.trim() || null,
      };
      if (editingCompanyId) {
        const res = await client.put(`/companies/${editingCompanyId}`, payload);
        setCompanies((current) => current.map((c) => (c.id === editingCompanyId ? res.data : c)));
      } else {
        const res = await client.post('/companies', payload);
        setCompanies((current) => [res.data, ...current]);
      }
      closeForm();
    } catch (err) {
      setFormError(err.response?.data?.detail || 'Unable to save company. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCompany = async (companyId) => {
    try {
      await client.delete(`/companies/${companyId}`);
      setCompanies((current) => current.filter((c) => c.id !== companyId));
    } catch (err) {
      console.error(err);
    }
  };

  if (loading) return <div className="animate-pulse-soft">Loading...</div>;

  return (
    <div className="space-y-6 animate-fade-in max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink tracking-tight flex items-center gap-2">
            <Building2 className="text-primary" /> Companies
          </h1>
          <p className="text-ink/60">Manage recruiting companies and their details.</p>
        </div>
        <button type="button" className="btn btn-primary whitespace-nowrap" onClick={openCreateForm}>
          <Plus size={18} className="mr-2" /> Add Company
        </button>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && closeForm()}>
          <div className="card w-full max-w-2xl" role="dialog" aria-modal="true" aria-labelledby="add-company-title">
            <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
              <div>
                <h2 id="add-company-title" className="text-xl font-bold text-ink">
                  {editingCompanyId ? 'Edit Company' : 'Add Company'}
                </h2>
                <p className="mt-1 text-sm text-ink/60">Enter the company details for placement drives.</p>
              </div>
              <button type="button" className="text-ink/50 hover:text-ink text-2xl leading-none" onClick={closeForm} aria-label="Close form">
                &times;
              </button>
            </div>

            <form onSubmit={handleSaveCompany} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="sm:col-span-2 text-sm font-medium text-ink">
                  Company name <span className="text-alert">*</span>
                  <input name="name" value={formData.name} onChange={handleFormChange} required className="input mt-1 w-full" placeholder="e.g. Acme Technologies" />
                </label>
                <label className="text-sm font-medium text-ink">
                  Package (LPA)
                  <input name="package_lpa" value={formData.package_lpa} onChange={handleFormChange} type="number" min="0" step="0.1" className="input mt-1 w-full" placeholder="e.g. 12.5" />
                </label>
                <label className="text-sm font-medium text-ink">
                  Expected visit date
                  <input name="visit_date" value={formData.visit_date} onChange={handleFormChange} type="date" className="input mt-1 w-full" />
                </label>
                <label className="sm:col-span-2 text-sm font-medium text-ink">
                  Website
                  <input name="website" value={formData.website} onChange={handleFormChange} type="url" className="input mt-1 w-full" placeholder="https://example.com" />
                </label>
                <label className="sm:col-span-2 text-sm font-medium text-ink">
                  Description
                  <textarea name="description" value={formData.description} onChange={handleFormChange} rows="3" className="input mt-1 w-full" placeholder="Brief company description" />
                </label>
              </div>

              {formError && <p className="text-sm text-alert" role="alert">{formError}</p>}
              <div className="flex justify-end gap-3 border-t border-border pt-4">
                <button type="button" className="btn btn-secondary" onClick={closeForm}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : editingCompanyId ? 'Update Company' : 'Save Company'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="card !p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-secondary text-ink/60 font-medium">
              <tr>
                <th className="px-6 py-4 rounded-tl-lg">Company Name</th>
                <th className="px-6 py-4">Package (LPA)</th>
                <th className="px-6 py-4">Expected Visit</th>
                <th className="px-6 py-4 text-right rounded-tr-lg">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {companies.map((company) => (
                <tr key={company.id} className="hover:bg-surface-secondary/50 transition-colors">
                  <td className="px-6 py-4">
                    <div className="font-medium text-ink">{company.name}</div>
                    <div className="text-xs text-ink/50 truncate max-w-xs">{company.description}</div>
                  </td>
                  <td className="px-6 py-4 font-medium">
                    {company.package_lpa != null ? `₹${company.package_lpa}` : '-'}
                  </td>
                  <td className="px-6 py-4 text-ink/60">
                    {company.visit_date ? new Date(company.visit_date).toLocaleDateString() : '-'}
                  </td>
                  <td className="px-6 py-4 text-right space-x-2">
                    <button
                      type="button"
                      className="p-2 text-ink/50 hover:text-primary transition-colors rounded-lg hover:bg-primary-50"
                      onClick={() => openEditForm(company)}
                      title="Edit company"
                    >
                      <Edit2 size={16} />
                    </button>
                    <button
                      type="button"
                      className="p-2 text-ink/50 hover:text-alert transition-colors rounded-lg hover:bg-alert-light"
                      onClick={() => handleDeleteCompany(company.id)}
                      title="Delete company"
                    >
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
              {companies.length === 0 && (
                <tr>
                  <td colSpan="4" className="px-6 py-8 text-center text-ink/50">
                    No companies found. Click "Add Company" to add one.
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

export default TPOCompanies;
