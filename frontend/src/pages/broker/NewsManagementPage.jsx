import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Globe, EyeOff } from 'lucide-react';
import { apiRequest } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import Modal from '../../components/common/Modal.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import { LoadingSpinner, ErrorBanner } from '../../components/common/StateFeedback.jsx';
import { formatDateTime } from '../../utils/formatters.js';

const EMPTY = {
  title: '',
  summary: '',
  body: '',
  category: 'Markets',
  source: 'ARTHX Market Desk',
  sentiment: 'neutral',
  relatedSymbols: '',
  status: 'draft',
};

export default function NewsManagementPage() {
  const toast = useToast();
  const [articles, setArticles] = useState([]);
  const [categories, setCategories] = useState(['Markets', 'Earnings', 'Economy', 'Technology', 'Banking', 'Energy', 'Regulation', 'Global']);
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
      const res = await apiRequest('/news?limit=100');
      setArticles(res.data || []);
      if (res.categories?.length) setCategories(res.categories);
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

  const openEdit = (a) => {
    setEditing(a);
    setForm({
      title: a.title,
      summary: a.summary,
      body: a.body,
      category: a.category,
      source: a.source,
      sentiment: a.sentiment,
      relatedSymbols: (a.relatedSymbols || []).join(', '),
      status: a.status,
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = editing
        ? await apiRequest(`/news/${editing._id}`, { method: 'PUT', body: JSON.stringify(form) })
        : await apiRequest('/news', { method: 'POST', body: JSON.stringify(form) });
      toast.success(res.message);
      setModalOpen(false);
      load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (article) => {
    try {
      const nextStatus = article.status === 'published' ? 'draft' : 'published';
      const res = await apiRequest(`/news/${article._id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: nextStatus }),
      });
      toast.success(nextStatus === 'published' ? 'Article published.' : 'Article moved to drafts.');
      load();
      return res;
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await apiRequest(`/news/${deleteTarget._id}`, { method: 'DELETE' });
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
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold">News Management</h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">Create, edit, publish, unpublish, or remove market news briefings.</p>
        </div>
        <button onClick={openCreate} className="arthx-btn-primary">
          <Plus className="w-4 h-4" /> Create Article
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
                  <th className="text-left px-5 py-3.5">Article</th>
                  <th className="text-left px-4 py-3.5">Category</th>
                  <th className="text-left px-4 py-3.5">Sentiment</th>
                  <th className="text-center px-4 py-3.5">Status</th>
                  <th className="text-left px-4 py-3.5">Published</th>
                  <th className="text-right px-5 py-3.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {articles.map((a) => (
                  <tr key={a._id} className="hover:bg-[var(--surface-elevated)]/45">
                    <td className="px-5 py-3.5 max-w-md">
                      <p className="font-bold line-clamp-1">{a.title}</p>
                      <p className="text-xs text-[var(--text-muted)] line-clamp-1">{a.source}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold">{a.category}</td>
                    <td className="px-4 py-3.5 text-xs capitalize">{a.sentiment}</td>
                    <td className="px-4 py-3.5 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${a.status === 'published' ? 'bg-[#16C784]/12 text-[#16C784]' : 'bg-amber-400/15 text-amber-400'}`}>
                        {a.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[var(--text-muted)]">{formatDateTime(a.publishedAt || a.updatedAt)}</td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap space-x-1">
                      <button onClick={() => togglePublish(a)} className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[#16C784] hover:bg-[#16C784]/10" title={a.status === 'published' ? 'Unpublish' : 'Publish'}>
                        {a.status === 'published' ? <EyeOff className="w-4 h-4" /> : <Globe className="w-4 h-4" />}
                      </button>
                      <button onClick={() => openEdit(a)} className="p-2 rounded-lg text-[var(--text-muted)] hover:text-sky-400 hover:bg-sky-500/10"><Pencil className="w-4 h-4" /></button>
                      <button onClick={() => setDeleteTarget(a)} className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[#EA3943] hover:bg-[#EA3943]/10"><Trash2 className="w-4 h-4" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Market News' : 'Create Market News'} size="lg">
        <form onSubmit={handleSave} className="space-y-4">
          <div><label className="arthx-label">Headline</label><input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="arthx-input" /></div>
          <div className="grid sm:grid-cols-3 gap-4">
            <div><label className="arthx-label">Category</label><select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="arthx-input">{categories.map((c) => <option key={c} value={c}>{c}</option>)}</select></div>
            <div><label className="arthx-label">Sentiment</label><select value={form.sentiment} onChange={(e) => setForm({ ...form, sentiment: e.target.value })} className="arthx-input"><option value="positive">Positive</option><option value="neutral">Neutral</option><option value="negative">Negative</option></select></div>
            <div><label className="arthx-label">Status</label><select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="arthx-input"><option value="draft">Draft</option><option value="published">Published</option></select></div>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div><label className="arthx-label">Source</label><input value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} className="arthx-input" /></div>
            <div><label className="arthx-label">Related Symbols (comma-separated)</label><input value={form.relatedSymbols} onChange={(e) => setForm({ ...form, relatedSymbols: e.target.value })} placeholder="TCS, INFY, NIFTY50" className="arthx-input" /></div>
          </div>
          <div><label className="arthx-label">Summary</label><textarea required rows={2} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} className="arthx-input resize-none" /></div>
          <div><label className="arthx-label">Full Article Body</label><textarea required rows={5} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} className="arthx-input resize-none" /></div>
          <div className="flex justify-end gap-3 pt-4 border-t border-[var(--border)]">
            <button type="button" onClick={() => setModalOpen(false)} className="arthx-btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="arthx-btn-primary">{saving ? 'Saving...' : editing ? 'Update Article' : 'Save Article'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog isOpen={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} onConfirm={handleDelete} title="Delete News Article" message={`Permanently delete "${deleteTarget?.title}"?`} />
    </div>
  );
}
