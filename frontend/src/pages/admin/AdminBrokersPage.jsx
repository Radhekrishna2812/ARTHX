import { useEffect, useState } from 'react';
import { Plus, ShieldCheck, ShieldOff, Link2 } from 'lucide-react';
import { apiRequest } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import Modal from '../../components/common/Modal.jsx';
import { LoadingSpinner, ErrorBanner } from '../../components/common/StateFeedback.jsx';
import { formatCurrency } from '../../utils/formatters.js';

export default function AdminBrokersPage() {
  const toast = useToast();
  const [brokers, setBrokers] = useState([]);
  const [maxBrokers, setMaxBrokers] = useState(15);
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '', licenseNumber: '', department: 'Trading Desk', phone: '' });
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [bRes, aRes] = await Promise.all([
        apiRequest('/admin/brokers'),
        apiRequest('/admin/assignments'),
      ]);
      setBrokers(bRes.data || []);
      if (bRes.maxBrokers) setMaxBrokers(bRes.maxBrokers);
      setAssignments(aRes.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest('/admin/brokers', { method: 'POST', body: JSON.stringify(form) });
      toast.success(res.message);
      setModalOpen(false);
      setForm({ name: '', email: '', password: '', licenseNumber: '', department: 'Trading Desk', phone: '' });
      load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (b) => {
    try {
      const res = await apiRequest(`/admin/brokers/${b.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: b.status === 'active' ? 'inactive' : 'active' }),
      });
      toast.success(res.message);
      load();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleAssign = async (userId, brokerId) => {
    if (!brokerId) return;
    try {
      const res = await apiRequest('/admin/assignments', {
        method: 'POST',
        body: JSON.stringify({ userId, brokerId }),
      });
      toast.success(res.message);
      load();
    } catch (err) {
      toast.error(err.message);
    }
  };

  if (loading) return <LoadingSpinner />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  const activeBrokers = brokers.filter((b) => b.status === 'active');
  const limitReached = brokers.length >= maxBrokers;

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold">Broker &amp; Assignment Management</h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Create/suspend brokers and control which users are assigned to each broker for trade execution ({brokers.length} / {maxBrokers} Brokers).
          </p>
        </div>
        <button
          onClick={() => setModalOpen(true)}
          disabled={limitReached}
          className="arthx-btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Plus className="w-4 h-4" /> {limitReached ? `Limit Reached (${maxBrokers}/${maxBrokers})` : 'Create Broker'}
        </button>
      </div>

      {/* Brokers List */}
      <div className="grid md:grid-cols-2 gap-5">
        {brokers.map((b) => (
          <div key={b.id} className="arthx-card p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display font-bold text-lg">{b.name}</h3>
                <p className="text-xs text-[var(--text-muted)]">{b.email}</p>
                <p className="text-xs text-[#16C784] mt-1 font-medium">{b.department} {b.licenseNumber ? `· ${b.licenseNumber}` : ''}</p>
              </div>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${b.status === 'active' ? 'bg-[#16C784]/12 text-[#16C784]' : 'bg-[#EA3943]/15 text-[#EA3943]'}`}>
                {b.status === 'active' ? 'Active' : 'Suspended'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-3 text-center text-xs bg-[var(--surface-elevated)]/60 rounded-xl p-3 tabular-nums">
              <div><p className="text-[var(--text-muted)]">Assigned</p><p className="font-bold text-base">{b.assignedCount}</p></div>
              <div><p className="text-[var(--text-muted)]">Trades</p><p className="font-bold text-base">{b.tradeCount}</p></div>
              <div><p className="text-[var(--text-muted)]">Volume</p><p className="font-bold text-sm">{formatCurrency(b.tradeVolume, 'INR')}</p></div>
            </div>
            <div className="flex justify-end">
              <button onClick={() => toggleStatus(b)} className="arthx-btn-secondary text-xs py-1.5 px-3">
                {b.status === 'active' ? <><ShieldOff className="w-3.5 h-3.5 text-amber-400" /> Suspend Broker</> : <><ShieldCheck className="w-3.5 h-3.5 text-[#16C784]" /> Reactivate Broker</>}
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* User-to-Broker Assignment Table */}
      <div className="arthx-card overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border)] flex items-center gap-2">
          <Link2 className="w-5 h-5 text-[#16C784]" />
          <h2 className="font-display font-bold text-lg">User → Broker Assignments</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--surface-elevated)]/60 text-xs uppercase tracking-wider text-[var(--text-muted)]">
                <th className="text-left px-5 py-3">User</th>
                <th className="text-left px-4 py-3">Current Broker</th>
                <th className="text-right px-5 py-3">Change Assignment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {assignments.map((row) => (
                <tr key={row.user_id} className="hover:bg-[var(--surface-elevated)]/40">
                  <td className="px-5 py-3.5">
                    <p className="font-bold">{row.user_name}</p>
                    <p className="text-xs text-[var(--text-muted)]">{row.user_email}</p>
                  </td>
                  <td className="px-4 py-3.5 text-xs">
                    {row.broker_name ? (
                      <span className="font-semibold text-[#16C784]">{row.broker_name} ({row.broker_email})</span>
                    ) : (
                      <span className="text-amber-400">Unassigned</span>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <select
                      value={row.broker_id || ''}
                      onChange={(e) => handleAssign(row.user_id, e.target.value)}
                      className="arthx-input w-56 text-xs inline-block"
                    >
                      <option value="">Select broker...</option>
                      {activeBrokers.map((b) => (
                        <option key={b.id} value={b.id}>{b.name}</option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Create Broker Account">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div><label className="arthx-label">Name</label><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="arthx-input" /></div>
            <div><label className="arthx-label">Email</label><input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="arthx-input" /></div>
            <div><label className="arthx-label">Password</label><input type="password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="arthx-input" /></div>
            <div><label className="arthx-label">License Number</label><input value={form.licenseNumber} onChange={(e) => setForm({ ...form, licenseNumber: e.target.value })} className="arthx-input" /></div>
            <div><label className="arthx-label">Department</label><input value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} className="arthx-input" /></div>
            <div><label className="arthx-label">Phone</label><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="arthx-input" /></div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border)]">
            <button type="button" onClick={() => setModalOpen(false)} className="arthx-btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="arthx-btn-primary">{saving ? 'Creating...' : 'Create Broker'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
