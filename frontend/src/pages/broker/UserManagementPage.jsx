import { useEffect, useState } from 'react';
import { Search, UserCheck, UserX, Trash2 } from 'lucide-react';
import { apiRequest } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import { LoadingSpinner, ErrorBanner } from '../../components/common/StateFeedback.jsx';
import { formatCurrency, formatSignedCurrency, formatPercent, formatDateTime } from '../../utils/formatters.js';
import { useLiveSync } from '../../utils/liveSync.js';

export default function UserManagementPage() {
  const toast = useToast();
  const [users, setUsers] = useState([]);
  const [stats, setStats] = useState({ total: 0, activeCount: 0, inactiveCount: 0 });
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const load = async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const qs = new URLSearchParams();
      qs.set('limit', '500');
      if (search.trim()) qs.set('search', search.trim());
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      const res = await apiRequest(`/users?${qs.toString()}`);
      setUsers(res.data || []);
      if (res.stats) setStats(res.stats);
    } catch (err) {
      if (!silent) setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(() => load(), 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, statusFilter]);

  useLiveSync(() => load({ silent: true }), { intervalMs: 5000, enabled: !deleteTarget });

  const toggleStatus = async (user) => {
    try {
      const res = await apiRequest(`/users/${user._id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: user.status === 'active' ? 'inactive' : 'active' }),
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
      const res = await apiRequest(`/users/${deleteTarget._id}`, { method: 'DELETE' });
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
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold">User Management</h1>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          View registered read-only user accounts, search records, and activate or deactivate access.
        </p>
      </div>

      <div className="grid sm:grid-cols-3 gap-4">
        <div className="arthx-card p-4"><p className="text-xs uppercase text-[var(--text-muted)] font-semibold">Total Users</p><p className="text-2xl font-display font-bold mt-1">{stats.total}</p></div>
        <div className="arthx-card p-4"><p className="text-xs uppercase text-[#16C784] font-semibold">Active</p><p className="text-2xl font-display font-bold mt-1 text-[#16C784]">{stats.activeCount}</p></div>
        <div className="arthx-card p-4"><p className="text-xs uppercase text-[#EA3943] font-semibold">Inactive</p><p className="text-2xl font-display font-bold mt-1 text-[#EA3943]">{stats.inactiveCount}</p></div>
      </div>

      <div className="arthx-card p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search users by name or email..." className="arthx-input pl-10" />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="arthx-input sm:w-44">
          <option value="all">All Statuses</option>
          <option value="active">Active Only</option>
          <option value="inactive">Inactive Only</option>
        </select>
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
                  <th className="text-left px-5 py-3.5">User</th>
                  <th className="text-right px-4 py-3.5">Wallet</th>
                  <th className="text-right px-4 py-3.5">Profit / Loss</th>
                  <th className="text-left px-4 py-3.5">Country</th>
                  <th className="text-left px-4 py-3.5">Registered</th>
                  <th className="text-left px-4 py-3.5">Last Login</th>
                  <th className="text-center px-4 py-3.5">Status</th>
                  <th className="text-right px-5 py-3.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)] tabular-nums">
                {users.map((u) => {
                  const totalPnl = Number(u.totalPnl || 0);
                  const realizedPnl = Number(u.realizedPnl || 0);
                  const unrealizedPnl = Number(u.unrealizedPnl || 0);
                  const pnlColor = totalPnl > 0 ? 'text-[#16C784]' : totalPnl < 0 ? 'text-[#EA3943]' : 'text-[var(--text-muted)]';
                  return (
                  <tr key={u._id} className="hover:bg-[var(--surface-elevated)]/45">
                    <td className="px-5 py-3.5">
                      <p className="font-bold">{u.name}</p>
                      <p className="text-xs text-[var(--text-muted)]">{u.email}</p>
                    </td>
                    <td className="px-4 py-3.5 text-right text-xs font-bold text-[#16C784] whitespace-nowrap">
                      {formatCurrency(u.walletBalance ?? 1000000, 'INR')}
                      <p className="text-[10px] font-normal text-[var(--text-muted)]">{u.holdingsCount || 0} held · {u.tradeCount || 0} trades</p>
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <p className={`text-xs font-bold ${pnlColor}`}>
                        {formatSignedCurrency(totalPnl, 'INR')}
                        {(u.tradeCount || 0) > 0 ? ` (${formatPercent(u.totalPnlPercent || 0)})` : ''}
                      </p>
                      <p className="text-[10px] text-[var(--text-muted)]">
                        R: <span className={realizedPnl > 0 ? 'text-[#16C784]' : realizedPnl < 0 ? 'text-[#EA3943]' : ''}>{formatSignedCurrency(realizedPnl, 'INR')}</span>
                        {' · '}
                        U: <span className={unrealizedPnl > 0 ? 'text-[#16C784]' : unrealizedPnl < 0 ? 'text-[#EA3943]' : ''}>{formatSignedCurrency(unrealizedPnl, 'INR')}</span>
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs">{u.country || '—'}</td>
                    <td className="px-4 py-3.5 text-xs text-[var(--text-muted)]">{formatDateTime(u.createdAt)}</td>
                    <td className="px-4 py-3.5 text-xs text-[var(--text-muted)]">{formatDateTime(u.lastLoginAt)}</td>
                    <td className="px-4 py-3.5 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${u.status === 'active' ? 'bg-[#16C784]/12 text-[#16C784]' : 'bg-[#EA3943]/12 text-[#EA3943]'}`}>
                        {u.status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap space-x-1">
                      <button
                        onClick={() => toggleStatus(u)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs font-semibold hover:border-[#16C784] transition-colors"
                      >
                        {u.status === 'active' ? <><UserX className="w-3.5 h-3.5 text-amber-400" /> Deactivate</> : <><UserCheck className="w-3.5 h-3.5 text-[#16C784]" /> Activate</>}
                      </button>
                      <button onClick={() => setDeleteTarget(u)} className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[#EA3943] hover:bg-[#EA3943]/10">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete User Account"
        message={`Permanently delete user account ${deleteTarget?.email} and their personal watchlist?`}
      />
    </div>
  );
}
