import { useEffect, useState } from 'react';
import { Plus, Pencil, ShieldCheck, ShieldOff, Trash2 } from 'lucide-react';
import { apiRequest } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import Modal from '../../components/common/Modal.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import { LoadingSpinner, ErrorBanner } from '../../components/common/StateFeedback.jsx';

const EMPTY = {
  name: '',
  email: '',
  password: '',
  licenseNumber: '',
  department: 'Market Operations',
  phone: '',
  permissions: [],
  status: 'active',
};

export default function BrokerManagementPage() {
  const toast = useToast();
  const [brokers, setBrokers] = useState([]);
  const [maxBrokers, setMaxBrokers] = useState(15);
  const [allPerms, setAllPerms] = useState([]);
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
      const res = await apiRequest('/brokers');
      setBrokers(res.data || []);
      if (res.maxBrokers) setMaxBrokers(res.maxBrokers);
      setAllPerms(res.availablePermissions || []);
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
    setForm({ ...EMPTY, permissions: allPerms });
    setModalOpen(true);
  };

  const openEdit = (b) => {
    setEditing(b);
    setForm({
      name: b.name,
      email: b.email,
      password: '',
      licenseNumber: b.licenseNumber || '',
      department: b.department || 'Market Operations',
      phone: b.phone || '',
      permissions: b.permissions || [],
      status: b.status,
    });
    setModalOpen(true);
  };

  const togglePermission = (perm) => {
    setForm((prev) => ({
      ...prev,
      permissions: prev.permissions.includes(perm)
        ? prev.permissions.filter((p) => p !== perm)
        : [...prev.permissions, perm],
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = editing
        ? await apiRequest(`/brokers/${editing._id}`, { method: 'PUT', body: JSON.stringify(form) })
        : await apiRequest('/brokers', { method: 'POST', body: JSON.stringify(form) });
      toast.success(res.message);
      setModalOpen(false);
      load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (broker) => {
    try {
      const res = await apiRequest(`/brokers/${broker._id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: broker.status === 'active' ? 'inactive' : 'active' }),
      });
      toast.success(res.message);
      load();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await apiRequest(`/brokers/${deleteTarget._id}`, { method: 'DELETE' });
      toast.success(res.message);
      load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeleteTarget(null);
    }
  };

  const limitReached = brokers.length >= maxBrokers;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold">Broker Management</h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Provision broker accounts, control operational status, and assign granular module permissions ({brokers.length} / {maxBrokers} Brokers).
          </p>
        </div>
        <button
          onClick={openCreate}
          disabled={limitReached}
          className="arthx-btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Plus className="w-4 h-4" /> {limitReached ? `Limit Reached (${maxBrokers}/${maxBrokers})` : 'Create Broker'}
        </button>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingSpinner />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {brokers.map((b) => (
            <div key={b._id} className="arthx-card p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display font-bold text-lg">{b.name}</h3>
                    {b.isPrimary && (
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-400/15 text-amber-400">
                        Primary Broker
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">{b.email}</p>
                  <p className="text-xs text-[#16C784] mt-1 font-medium">
                    {b.department} {b.licenseNumber ? `· ${b.licenseNumber}` : ''}
                  </p>
                </div>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${b.status === 'active' ? 'bg-[#16C784]/12 text-[#16C784]' : 'bg-[#EA3943]/12 text-[#EA3943]'}`}>
                  {b.status}
                </span>
              </div>

              <div>
                <p className="text-[11px] uppercase font-semibold text-[var(--text-muted)] mb-2">
                  Assigned Permissions ({b.permissions?.length || 0})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(b.permissions || []).map((p) => (
                    <span key={p} className="text-[10px] px-2 py-0.5 rounded-md bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--text-muted)]">
                      {p.replace('manage_', '').replace('view_', '')}
                    </span>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-[var(--border)] flex items-center justify-end gap-2">
                <button onClick={() => openEdit(b)} className="arthx-btn-secondary text-xs py-1.5 px-3">
                  <Pencil className="w-3.5 h-3.5" /> Edit
                </button>
                {!b.isPrimary && (
                  <>
                    <button onClick={() => toggleStatus(b)} className="arthx-btn-secondary text-xs py-1.5 px-3">
                      {b.status === 'active' ? <><ShieldOff className="w-3.5 h-3.5 text-amber-400" /> Deactivate</> : <><ShieldCheck className="w-3.5 h-3.5 text-[#16C784]" /> Activate</>}
                    </button>
                    <button onClick={() => setDeleteTarget(b)} className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[#EA3943] hover:bg-[#EA3943]/10">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={editing ? `Edit Broker · ${editing.name}` : 'Create Broker Account'} size="lg">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div><label className="arthx-label">Full Name</label><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="arthx-input" /></div>
            <div><label className="arthx-label">Email Address</label><input type="email" required disabled={Boolean(editing)} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="arthx-input disabled:opacity-60" /></div>
            <div><label className="arthx-label">{editing ? 'Reset Password (Optional)' : 'Temporary Password'}</label><input type="password" required={!editing} minLength={editing ? undefined : 8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="arthx-input" placeholder="Min 8 characters" /></div>
            <div><label className="arthx-label">License Number</label><input value={form.licenseNumber} onChange={(e) => setForm({ ...form, licenseNumber: e.target.value })} className="arthx-input" /></div>
            <div><label className="arthx-label">Department</label><input value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} className="arthx-input" /></div>
            <div><label className="arthx-label">Phone</label><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="arthx-input" /></div>
          </div>

          {!editing?.isPrimary && (
            <div>
              <label className="arthx-label">Module Permissions</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                {allPerms.map((perm) => (
                  <label key={perm} className="flex items-center gap-2 text-xs p-2 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)]/50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.permissions.includes(perm)}
                      onChange={() => togglePermission(perm)}
                      className="accent-[#16C784]"
                    />
                    <span className="capitalize">{perm.replace(/_/g, ' ')}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-4 border-t border-[var(--border)]">
            <button type="button" onClick={() => setModalOpen(false)} className="arthx-btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="arthx-btn-primary">{saving ? 'Saving...' : editing ? 'Update Broker' : 'Create Broker'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog isOpen={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} onConfirm={handleDelete} title="Delete Broker Account" message={`Delete broker account ${deleteTarget?.email}?`} />
    </div>
  );
}
