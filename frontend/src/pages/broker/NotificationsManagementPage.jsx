import { useEffect, useState } from 'react';
import { Bell, Plus, Trash2, ToggleLeft, ToggleRight } from 'lucide-react';
import { apiRequest } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import Modal from '../../components/common/Modal.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import { LoadingSpinner, ErrorBanner } from '../../components/common/StateFeedback.jsx';
import { formatDateTime } from '../../utils/formatters.js';

const EMPTY = { title: '', message: '', type: 'announcement', priority: 'medium', targetAudience: 'all', isActive: true };

export default function NotificationsManagementPage() {
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest('/notifications?manage=true');
      setItems(res.data || []);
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
      const res = await apiRequest('/notifications', { method: 'POST', body: JSON.stringify(form) });
      toast.success(res.message);
      setModalOpen(false);
      setForm(EMPTY);
      load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (n) => {
    try {
      await apiRequest(`/notifications/${n._id}`, { method: 'PUT', body: JSON.stringify({ isActive: !n.isActive }) });
      toast.info(n.isActive ? 'Announcement paused.' : 'Announcement activated.');
      load();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await apiRequest(`/notifications/${deleteTarget._id}`, { method: 'DELETE' });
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
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold">Notifications &amp; Announcements</h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">Broadcast platform alerts to Users, Brokers, or everyone.</p>
        </div>
        <button onClick={() => setModalOpen(true)} className="arthx-btn-primary">
          <Plus className="w-4 h-4" /> New Announcement
        </button>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingSpinner />
      ) : (
        <div className="space-y-4">
          {items.map((n) => (
            <div key={n._id} className="arthx-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Bell className="w-4 h-4 text-[#16C784]" />
                  <h3 className="font-display font-bold text-base">{n.title}</h3>
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-[var(--surface-elevated)] text-[var(--text-muted)]">
                    Audience: {n.targetAudience}
                  </span>
                  <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${n.priority === 'high' ? 'bg-[#EA3943]/15 text-[#EA3943]' : 'bg-sky-500/12 text-sky-400'}`}>
                    {n.priority}
                  </span>
                </div>
                <p className="text-sm text-[var(--text-muted)]">{n.message}</p>
                <p className="text-[11px] text-[var(--text-muted)]">{formatDateTime(n.createdAt)}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button onClick={() => toggleActive(n)} className="arthx-btn-secondary text-xs py-1.5 px-3">
                  {n.isActive ? <><ToggleRight className="w-4 h-4 text-[#16C784]" /> Active</> : <><ToggleLeft className="w-4 h-4" /> Paused</>}
                </button>
                <button onClick={() => setDeleteTarget(n)} className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[#EA3943] hover:bg-[#EA3943]/10">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Create Announcement">
        <form onSubmit={handleCreate} className="space-y-4">
          <div><label className="arthx-label">Title</label><input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="arthx-input" /></div>
          <div className="grid sm:grid-cols-3 gap-4">
            <div><label className="arthx-label">Audience</label><select value={form.targetAudience} onChange={(e) => setForm({ ...form, targetAudience: e.target.value })} className="arthx-input"><option value="all">All Accounts</option><option value="users">Users Only</option><option value="brokers">Brokers Only</option></select></div>
            <div><label className="arthx-label">Type</label><select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="arthx-input"><option value="announcement">Announcement</option><option value="market">Market Notice</option><option value="alert">Alert</option><option value="maintenance">Maintenance</option><option value="info">Info</option></select></div>
            <div><label className="arthx-label">Priority</label><select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="arthx-input"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></div>
          </div>
          <div><label className="arthx-label">Message</label><textarea required rows={4} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className="arthx-input resize-none" /></div>
          <div className="flex justify-end gap-3 pt-4 border-t border-[var(--border)]">
            <button type="button" onClick={() => setModalOpen(false)} className="arthx-btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="arthx-btn-primary">{saving ? 'Publishing...' : 'Publish Announcement'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog isOpen={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} onConfirm={handleDelete} title="Delete Announcement" message={`Remove announcement "${deleteTarget?.title}"?`} />
    </div>
  );
}
