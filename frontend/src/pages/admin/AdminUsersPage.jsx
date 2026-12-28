import { useEffect, useState } from 'react';
import { Search, Eye, UserCheck, UserX, Wallet } from 'lucide-react';
import { apiRequest } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import Modal from '../../components/common/Modal.jsx';
import { LoadingSpinner, ErrorBanner } from '../../components/common/StateFeedback.jsx';
import { formatCurrency, formatSignedCurrency, formatPercent, formatDateTime } from '../../utils/formatters.js';
import { useLiveSync } from '../../utils/liveSync.js';

export default function AdminUsersPage() {
  const toast = useToast();
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState(null);
  const [walletTarget, setWalletTarget] = useState(null);
  const [walletForm, setWalletForm] = useState({ mode: 'credit', amount: '', reason: '' });

  const load = async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      const res = await apiRequest(`/admin/users?${qs.toString()}`);
      setUsers(res.data || []);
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

  useLiveSync(() => load({ silent: true }), { intervalMs: 5000, enabled: !walletTarget && !detail });

  const openDetails = async (u) => {
    try {
      const res = await apiRequest(`/admin/users/${u.id}/details`);
      setDetail(res.data);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const toggleStatus = async (u) => {
    try {
      const res = await apiRequest(`/admin/users/${u.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: u.status === 'active' ? 'inactive' : 'active' }),
      });
      toast.success(res.message);
      load();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleWalletAdjust = async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest(`/admin/users/${walletTarget.id}/wallet-adjust`, {
        method: 'POST',
        body: JSON.stringify({
          mode: walletForm.mode,
          amount: Number(walletForm.amount),
          reason: walletForm.reason,
        }),
      });
      toast.success(res.message);
      setWalletTarget(null);
      setWalletForm({ mode: 'credit', amount: '', reason: '' });
      load();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold">User Management</h1>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Inspect virtual wallets, portfolios, and trade history; suspend/reactivate users (revokes active sessions immediately).
        </p>
      </div>

      <div className="arthx-card p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search users..." className="arthx-input pl-10" />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="arthx-input sm:w-44">
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Suspended</option>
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
                  <th className="text-left px-4 py-3.5">Assigned Broker</th>
                  <th className="text-right px-4 py-3.5">Wallet Balance</th>
                  <th className="text-right px-4 py-3.5">Profit / Loss</th>
                  <th className="text-right px-4 py-3.5">Holdings / Trades</th>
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
                  <tr key={u.id} className="hover:bg-[var(--surface-elevated)]/40">
                    <td className="px-5 py-3.5">
                      <p className="font-bold">{u.name}</p>
                      <p className="text-xs text-[var(--text-muted)]">{u.email}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs">{u.assignedBrokerName || <span className="text-amber-400">Unassigned</span>}</td>
                    <td className="px-4 py-3.5 text-right font-bold text-[#16C784]">{formatCurrency(u.walletBalance, 'INR')}</td>
                    <td className="px-4 py-3.5 text-right">
                      <p className={`font-bold text-xs ${pnlColor}`}>
                        {formatSignedCurrency(totalPnl, 'INR')}
                        {u.tradeCount > 0 ? ` (${formatPercent(u.totalPnlPercent || 0)})` : ''}
                      </p>
                      <p className="text-[10px] text-[var(--text-muted)] whitespace-nowrap">
                        R: <span className={realizedPnl > 0 ? 'text-[#16C784]' : realizedPnl < 0 ? 'text-[#EA3943]' : ''}>{formatSignedCurrency(realizedPnl, 'INR')}</span>
                        {' · '}
                        U: <span className={unrealizedPnl > 0 ? 'text-[#16C784]' : unrealizedPnl < 0 ? 'text-[#EA3943]' : ''}>{formatSignedCurrency(unrealizedPnl, 'INR')}</span>
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-right text-xs text-[var(--text-muted)]">{u.holdingsCount} / {u.tradeCount}</td>
                    <td className="px-4 py-3.5 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${u.status === 'active' ? 'bg-[#16C784]/12 text-[#16C784]' : 'bg-[#EA3943]/15 text-[#EA3943]'}`}>
                        {u.status === 'active' ? 'Active' : 'Suspended'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap space-x-1">
                      <button onClick={() => openDetails(u)} className="p-2 rounded-lg text-[var(--text-muted)] hover:text-sky-400 hover:bg-sky-500/10" title="View Wallet & History"><Eye className="w-4 h-4" /></button>
                      <button onClick={() => setWalletTarget(u)} className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[#16C784] hover:bg-[#16C784]/10" title="Adjust Wallet"><Wallet className="w-4 h-4" /></button>
                      <button onClick={() => toggleStatus(u)} className="p-2 rounded-lg text-[var(--text-muted)] hover:text-amber-400 hover:bg-amber-400/10" title={u.status === 'active' ? 'Suspend User' : 'Reactivate User'}>
                        {u.status === 'active' ? <UserX className="w-4 h-4" /> : <UserCheck className="w-4 h-4 text-[#16C784]" />}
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

      {/* User Details Modal */}
      <Modal isOpen={Boolean(detail)} onClose={() => setDetail(null)} title={detail?.user?.name || 'User Details'} subtitle={detail?.user?.email} size="xl">
        {detail && (
          <div className="space-y-5 text-sm">
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
              <div className="rounded-xl bg-[var(--surface-elevated)] p-3.5">
                <p className="text-[11px] uppercase text-[var(--text-muted)] font-semibold">Wallet Balance</p>
                <p className="text-lg font-display font-bold text-[#16C784] mt-0.5">{formatCurrency(detail.wallet?.balance || 0, 'INR')}</p>
              </div>
              <div className="rounded-xl bg-[var(--surface-elevated)] p-3.5">
                <p className="text-[11px] uppercase text-[var(--text-muted)] font-semibold">Realized P&amp;L</p>
                <p className={`text-lg font-display font-bold mt-0.5 ${(detail.summary?.realizedPnl || 0) >= 0 ? 'text-[#16C784]' : 'text-[#EA3943]'}`}>
                  {formatSignedCurrency(detail.summary?.realizedPnl || 0, 'INR')}
                </p>
              </div>
              <div className="rounded-xl bg-[var(--surface-elevated)] p-3.5">
                <p className="text-[11px] uppercase text-[var(--text-muted)] font-semibold">Unrealized P&amp;L</p>
                <p className={`text-lg font-display font-bold mt-0.5 ${(detail.summary?.unrealizedPnl || 0) >= 0 ? 'text-[#16C784]' : 'text-[#EA3943]'}`}>
                  {formatSignedCurrency(detail.summary?.unrealizedPnl || 0, 'INR')}
                </p>
              </div>
              <div className="rounded-xl bg-[var(--surface-elevated)] p-3.5">
                <p className="text-[11px] uppercase text-[var(--text-muted)] font-semibold">Net Total P&amp;L</p>
                <p className={`text-lg font-display font-bold mt-0.5 ${(detail.summary?.totalPnl || 0) >= 0 ? 'text-[#16C784]' : 'text-[#EA3943]'}`}>
                  {formatSignedCurrency(detail.summary?.totalPnl || 0, 'INR')}
                </p>
              </div>
            </div>
            <div>
              <h4 className="font-bold mb-2">Portfolio Holdings ({detail.portfolio?.length || 0})</h4>
              {detail.portfolio?.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No holdings yet.</p>
              ) : (
                <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-xl">
                  {detail.portfolio.map((h) => (
                    <div key={h.stockId} className="px-4 py-2.5 flex justify-between items-center text-xs tabular-nums gap-3">
                      <span><strong>{h.symbol}</strong> · {h.quantity} share(s) @ avg {formatCurrency(h.averageBuyPrice, 'INR')}</span>
                      <div className="text-right">
                        <strong>{formatCurrency(h.currentValue, 'INR')}</strong>
                        <p className={`text-[10px] font-bold ${(h.pnl || 0) >= 0 ? 'text-[#16C784]' : 'text-[#EA3943]'}`}>
                          {formatSignedCurrency(h.pnl || 0, 'INR')} ({formatPercent(h.pnlPercent || 0)})
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div>
              <h4 className="font-bold mb-2">Transaction History ({detail.transactions?.length || 0})</h4>
              {detail.transactions?.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No executed trades.</p>
              ) : (
                <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-xl max-h-64 overflow-y-auto">
                  {detail.transactions.map((tx) => {
                    const hasRealized = tx.type === 'SELL' && tx.realizedPnl !== null && tx.realizedPnl !== undefined;
                    return (
                      <div key={tx.id} className="px-4 py-2.5 flex justify-between items-center text-xs gap-3 tabular-nums">
                        <div>
                          <span className={`font-bold ${tx.type === 'BUY' ? 'text-[#16C784]' : 'text-[#EA3943]'}`}>{tx.type}</span>{' '}
                          <strong>{tx.quantity} {tx.stockSymbol}</strong> · Broker: {tx.brokerName}
                          <p className="text-[10px] text-[var(--text-muted)]">{tx.transactionCode} · {formatDateTime(tx.executedAt)}</p>
                        </div>
                        <div className="text-right">
                          <strong>{formatCurrency(tx.totalAmount, 'INR')}</strong>
                          {hasRealized && (
                            <p className={`text-[10px] font-bold ${tx.realizedPnl >= 0 ? 'text-[#16C784]' : 'text-[#EA3943]'}`}>
                              P&amp;L: {formatSignedCurrency(tx.realizedPnl, 'INR')} ({formatPercent(tx.realizedPnlPercent)})
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Wallet Adjustment Modal */}
      <Modal isOpen={Boolean(walletTarget)} onClose={() => setWalletTarget(null)} title={`Adjust Wallet · ${walletTarget?.name || ''}`} size="sm">
        <form onSubmit={handleWalletAdjust} className="space-y-4">
          <p className="text-xs text-[var(--text-muted)]">Current balance: <strong>{formatCurrency(walletTarget?.walletBalance || 0, 'INR')}</strong>. Every adjustment is written to the Audit Log.</p>
          <div>
            <label className="arthx-label">Adjustment Type</label>
            <select value={walletForm.mode} onChange={(e) => setWalletForm({ ...walletForm, mode: e.target.value })} className="arthx-input">
              <option value="credit">Credit (Add Funds)</option>
              <option value="debit">Debit (Deduct Funds)</option>
            </select>
          </div>
          <div>
            <label className="arthx-label">Amount (INR)</label>
            <input type="number" step="0.01" min="1" required value={walletForm.amount} onChange={(e) => setWalletForm({ ...walletForm, amount: e.target.value })} className="arthx-input" />
          </div>
          <div>
            <label className="arthx-label">Audit Reason</label>
            <input required minLength={4} value={walletForm.reason} onChange={(e) => setWalletForm({ ...walletForm, reason: e.target.value })} placeholder="e.g., Simulation reset / top-up" className="arthx-input" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setWalletTarget(null)} className="arthx-btn-secondary">Cancel</button>
            <button type="submit" className="arthx-btn-primary">Apply Adjustment</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
