import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Search } from 'lucide-react';
import { apiRequest } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import Modal from '../../components/common/Modal.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import { LoadingSpinner, ErrorBanner, EmptyState } from '../../components/common/StateFeedback.jsx';
import { formatCompact } from '../../utils/formatters.js';

const EMPTY = {
  name: '',
  symbol: '',
  sector: '',
  industry: '',
  exchange: 'NSE',
  headquarters: '',
  ceo: '',
  foundedYear: '',
  employees: '',
  website: '',
  marketCap: '',
  isin: '',
  description: '',
  status: 'active',
};

export default function CompanyManagementPage() {
  const toast = useToast();
  const [companies, setCompanies] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({ limit: '200' });
      if (search.trim()) qs.set('search', search.trim());
      const res = await apiRequest(`/companies?${qs.toString()}`);
      setCompanies(res.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY);
    setModalOpen(true);
  };

  const openEdit = (co) => {
    setEditing(co);
    setForm({
      name: co.name || '',
      symbol: co.symbol || '',
      sector: co.sector || '',
      industry: co.industry || '',
      exchange: co.exchange || 'NSE',
      headquarters: co.headquarters || '',
      ceo: co.ceo || '',
      foundedYear: co.foundedYear || '',
      employees: co.employees || '',
      website: co.website || '',
      marketCap: co.marketCap || '',
      isin: co.isin || '',
      description: co.description || '',
      status: co.status || 'active',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        marketCap: Number(form.marketCap || 0),
        foundedYear: form.foundedYear ? Number(form.foundedYear) : '',
        employees: form.employees ? Number(form.employees) : '',
      };
      const res = editing
        ? await apiRequest(`/companies/${editing._id}`, { method: 'PUT', body: JSON.stringify(payload) })
        : await apiRequest('/companies', { method: 'POST', body: JSON.stringify(payload) });
      toast.success(res.message);
      setModalOpen(false);
      load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await apiRequest(`/companies/${deleteTarget._id}?force=true`, { method: 'DELETE' });
      toast.success(res.message);
      load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeleteTarget(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold">Company Management</h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">Manage corporate profiles, leadership, and market metadata.</p>
        </div>
        <button onClick={openCreate} className="arthx-btn-primary">
          <Plus className="w-4 h-4" /> Add Company
        </button>
      </div>

      <div className="arthx-card p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search companies..."
            className="arthx-input pl-10"
          />
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingSpinner />
      ) : companies.length === 0 ? (
        <EmptyState title="No companies registered" description="Add your first company profile." />
      ) : (
        <div className="arthx-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-elevated)]/60 text-xs uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="text-left px-5 py-3.5">Company</th>
                  <th className="text-left px-4 py-3.5">Sector</th>
                  <th className="text-left px-4 py-3.5">Exchange</th>
                  <th className="text-left px-4 py-3.5">CEO</th>
                  <th className="text-right px-4 py-3.5">Market Cap</th>
                  <th className="text-center px-4 py-3.5">Status</th>
                  <th className="text-right px-5 py-3.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {companies.map((c) => (
                  <tr key={c._id} className="hover:bg-[var(--surface-elevated)]/45">
                    <td className="px-5 py-3.5">
                      <p className="font-bold">{c.name}</p>
                      <p className="text-xs text-[#16C784] font-semibold">{c.symbol}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[var(--text-muted)]">{c.sector}</td>
                    <td className="px-4 py-3.5 text-xs font-semibold">{c.exchange}</td>
                    <td className="px-4 py-3.5 text-xs">{c.ceo || '—'}</td>
                    <td className="px-4 py-3.5 text-right text-xs font-semibold tabular-nums">
                      {c.marketCap ? formatCompact(c.marketCap, '₹') : '—'}
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${c.status === 'active' ? 'bg-[#16C784]/12 text-[#16C784]' : 'bg-slate-500/15 text-[var(--text-muted)]'}`}>
                        {c.status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <button onClick={() => openEdit(c)} className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[#16C784] hover:bg-[#16C784]/10"><Pencil className="w-4 h-4" /></button>
                      <button onClick={() => setDeleteTarget(c)} className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[#EA3943] hover:bg-[#EA3943]/10"><Trash2 className="w-4 h-4" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={editing ? `Edit Company · ${editing.symbol}` : 'Add New Company'} size="lg">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="arthx-label">Company Name</label>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="arthx-input" />
            </div>
            <div>
              <label className="arthx-label">Symbol</label>
              <input required value={form.symbol} onChange={(e) => setForm({ ...form, symbol: e.target.value.toUpperCase() })} className="arthx-input" />
            </div>
            <div>
              <label className="arthx-label">Sector</label>
              <input required value={form.sector} onChange={(e) => setForm({ ...form, sector: e.target.value })} className="arthx-input" />
            </div>
            <div>
              <label className="arthx-label">Industry</label>
              <input value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })} className="arthx-input" />
            </div>
            <div>
              <label className="arthx-label">Exchange</label>
              <input required value={form.exchange} onChange={(e) => setForm({ ...form, exchange: e.target.value.toUpperCase() })} className="arthx-input" />
            </div>
            <div>
              <label className="arthx-label">ISIN</label>
              <input value={form.isin} onChange={(e) => setForm({ ...form, isin: e.target.value.toUpperCase() })} className="arthx-input" />
            </div>
            <div>
              <label className="arthx-label">CEO</label>
              <input value={form.ceo} onChange={(e) => setForm({ ...form, ceo: e.target.value })} className="arthx-input" />
            </div>
            <div>
              <label className="arthx-label">Headquarters</label>
              <input value={form.headquarters} onChange={(e) => setForm({ ...form, headquarters: e.target.value })} className="arthx-input" />
            </div>
            <div>
              <label className="arthx-label">Founded Year</label>
              <input type="number" value={form.foundedYear} onChange={(e) => setForm({ ...form, foundedYear: e.target.value })} className="arthx-input" />
            </div>
            <div>
              <label className="arthx-label">Employees</label>
              <input type="number" value={form.employees} onChange={(e) => setForm({ ...form, employees: e.target.value })} className="arthx-input" />
            </div>
            <div>
              <label className="arthx-label">Market Cap</label>
              <input type="number" value={form.marketCap} onChange={(e) => setForm({ ...form, marketCap: e.target.value })} className="arthx-input" />
            </div>
            <div>
              <label className="arthx-label">Status</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="arthx-input">
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="arthx-label">Website</label>
              <input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} className="arthx-input" placeholder="https://..." />
            </div>
            <div className="sm:col-span-2">
              <label className="arthx-label">Description</label>
              <textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="arthx-input resize-none" />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-[var(--border)]">
            <button type="button" onClick={() => setModalOpen(false)} className="arthx-btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="arthx-btn-primary">{saving ? 'Saving...' : editing ? 'Update Company' : 'Create Company'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Company"
        message={`Delete ${deleteTarget?.name} (${deleteTarget?.symbol})? Any linked stock listings will also be removed.`}
      />
    </div>
  );
}
