import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { apiRequest } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import Modal from '../../components/common/Modal.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import DataSourceBadge from '../../components/common/DataSourceBadge.jsx';
import { LoadingSpinner, ErrorBanner } from '../../components/common/StateFeedback.jsx';
import { formatNumber, formatPercent } from '../../utils/formatters.js';

const EMPTY = {
  name: '',
  symbol: '',
  exchange: 'NSE',
  category: 'benchmark',
  value: '',
  previousClose: '',
  open: '',
  dayHigh: '',
  dayLow: '',
  dataSource: 'manual',
  status: 'active',
  description: '',
};

export default function IndexManagementPage() {
  const toast = useToast();
  const [indices, setIndices] = useState([]);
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
      const res = await apiRequest('/indices');
      setIndices(res.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY);
    setModalOpen(true);
  };

  const openEdit = (idx) => {
    setEditing(idx);
    setForm({
      name: idx.name,
      symbol: idx.symbol,
      exchange: idx.exchange,
      category: idx.category,
      value: idx.value,
      previousClose: idx.previousClose,
      open: idx.open,
      dayHigh: idx.dayHigh,
      dayLow: idx.dayLow,
      dataSource: idx.dataSource,
      status: idx.status,
      description: idx.description || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        value: Number(form.value),
        previousClose: Number(form.previousClose || form.value),
        open: Number(form.open || form.value),
        dayHigh: Number(form.dayHigh || form.value),
        dayLow: Number(form.dayLow || form.value),
      };
      const res = editing
        ? await apiRequest(`/indices/${editing._id}`, { method: 'PUT', body: JSON.stringify(payload) })
        : await apiRequest('/indices', { method: 'POST', body: JSON.stringify(payload) });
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
      const res = await apiRequest(`/indices/${deleteTarget._id}`, { method: 'DELETE' });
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
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold">Index Management</h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">Manage NIFTY 50, SENSEX, BANK NIFTY, and sectoral indices.</p>
        </div>
        <button onClick={openCreate} className="arthx-btn-primary">
          <Plus className="w-4 h-4" /> Add Index
        </button>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingSpinner />
      ) : (
        <div className="arthx-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-elevated)]/60 text-xs uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="text-left px-5 py-3.5">Index</th>
                  <th className="text-left px-4 py-3.5">Exchange / Type</th>
                  <th className="text-right px-4 py-3.5">Value</th>
                  <th className="text-right px-4 py-3.5">Change</th>
                  <th className="text-center px-4 py-3.5">Source</th>
                  <th className="text-center px-4 py-3.5">Status</th>
                  <th className="text-right px-5 py-3.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {indices.map((i) => (
                  <tr key={i._id} className="hover:bg-[var(--surface-elevated)]/45">
                    <td className="px-5 py-3.5">
                      <p className="font-bold">{i.name}</p>
                      <p className="text-xs text-[var(--text-muted)]">{i.symbol}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <span className="font-semibold">{i.exchange}</span> · <span className="capitalize text-[var(--text-muted)]">{i.category}</span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-bold tabular-nums">{formatNumber(i.value)}</td>
                    <td className={`px-4 py-3.5 text-right font-semibold tabular-nums ${i.changePercent >= 0 ? 'text-[#16C784]' : 'text-[#EA3943]'}`}>
                      {formatPercent(i.changePercent)}
                    </td>
                    <td className="px-4 py-3.5 text-center"><DataSourceBadge source={i.dataSource} /></td>
                    <td className="px-4 py-3.5 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${i.status === 'active' ? 'bg-[#16C784]/12 text-[#16C784]' : 'bg-slate-500/15 text-[var(--text-muted)]'}`}>{i.status}</span>
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <button onClick={() => openEdit(i)} className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[#16C784] hover:bg-[#16C784]/10"><Pencil className="w-4 h-4" /></button>
                      <button onClick={() => setDeleteTarget(i)} className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[#EA3943] hover:bg-[#EA3943]/10"><Trash2 className="w-4 h-4" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={editing ? `Edit Index · ${editing.name}` : 'Add Market Index'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div><label className="arthx-label">Name</label><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="arthx-input" /></div>
            <div><label className="arthx-label">Symbol</label><input required value={form.symbol} onChange={(e) => setForm({ ...form, symbol: e.target.value.toUpperCase() })} className="arthx-input" /></div>
            <div><label className="arthx-label">Exchange</label><input value={form.exchange} onChange={(e) => setForm({ ...form, exchange: e.target.value.toUpperCase() })} className="arthx-input" /></div>
            <div>
              <label className="arthx-label">Category</label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="arthx-input">
                <option value="benchmark">Benchmark</option>
                <option value="sectoral">Sectoral</option>
                <option value="broad">Broad Market</option>
                <option value="volatility">Volatility</option>
              </select>
            </div>
            <div><label className="arthx-label">Current Value</label><input type="number" step="0.01" required value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} className="arthx-input" /></div>
            <div><label className="arthx-label">Previous Close</label><input type="number" step="0.01" value={form.previousClose} onChange={(e) => setForm({ ...form, previousClose: e.target.value })} className="arthx-input" /></div>
            <div><label className="arthx-label">Data Source</label>
              <select value={form.dataSource} onChange={(e) => setForm({ ...form, dataSource: e.target.value })} className="arthx-input">
                <option value="manual">Manual</option><option value="simulated">Simulated</option><option value="historical">Historical</option><option value="delayed">Delayed</option><option value="live">Live</option>
              </select>
            </div>
            <div><label className="arthx-label">Status</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="arthx-input">
                <option value="active">Active</option><option value="inactive">Inactive</option>
              </select>
            </div>
            <div className="sm:col-span-2"><label className="arthx-label">Description</label><textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="arthx-input resize-none" /></div>
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-[var(--border)]">
            <button type="button" onClick={() => setModalOpen(false)} className="arthx-btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="arthx-btn-primary">{saving ? 'Saving...' : editing ? 'Update Index' : 'Create Index'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog isOpen={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} onConfirm={handleDelete} title="Delete Market Index" message={`Delete ${deleteTarget?.name} (${deleteTarget?.symbol})?`} />
    </div>
  );
}
