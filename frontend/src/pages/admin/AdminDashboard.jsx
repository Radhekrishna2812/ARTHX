import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, Shield, LineChart, ArrowLeftRight, Wallet, Clock, ScrollText, AlertTriangle } from 'lucide-react';
import { apiRequest } from '../../services/api.js';
import StatCard from '../../components/common/StatCard.jsx';
import { LoadingSpinner, ErrorBanner } from '../../components/common/StateFeedback.jsx';
import { formatCompact, formatCurrency, formatDateTime } from '../../utils/formatters.js';
import { useLiveSync } from '../../utils/liveSync.js';

export default function AdminDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const res = await apiRequest('/admin/dashboard');
      setData(res.data);
    } catch (err) {
      if (!silent) setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  useLiveSync(() => load({ silent: true }), { intervalMs: 5000 });

  if (loading) return <LoadingSpinner label="Loading Admin dashboard..." />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  const c = data?.counts || {};
  const sched = data?.schedule;

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[#16C784]">Platform Governance</p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text)] mt-0.5">
            Admin Dashboard
          </h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Monitor users, brokers, assignments, virtual wallet funds, trading schedule, and executed trades.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/admin/brokers" className="arthx-btn-primary text-xs py-2">Assign Users &amp; Brokers</Link>
          <Link to="/admin/schedule" className="arthx-btn-secondary text-xs py-2">
            <Clock className="w-3.5 h-3.5" /> Trading Schedule
          </Link>
        </div>
      </div>

      {/* Primary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <StatCard label="Registered Users" value={c.totalUsers || 0} subtext={`${c.activeUsers || 0} active · ${c.suspendedUsers || 0} suspended`} icon={Users} accent="sky" />
        <StatCard label="Brokers" value={c.totalBrokers || 0} subtext={`${c.activeBrokers || 0} active · ${c.suspendedBrokers || 0} suspended`} icon={Shield} accent="emerald" />
        <StatCard label="Executed Trades" value={c.totalTrades || 0} subtext={`Volume ${formatCompact(c.totalTradeVolume || 0, '₹')}`} icon={ArrowLeftRight} accent="violet" />
        <StatCard label="Total Virtual Funds" value={formatCompact(c.totalWalletFunds || 0, '₹')} subtext={`${c.assignedUsers || 0} user(s) assigned`} icon={Wallet} accent="emerald" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <StatCard label="Listed Stocks" value={c.totalStocks || 0} subtext={`${c.totalCompanies || 0} companies`} icon={LineChart} accent="sky" />
        <StatCard
          label="Trading Schedule"
          value={sched?.trading_enabled ? 'ENABLED' : 'DISABLED'}
          subtext={sched ? `${sched.open_time} – ${sched.close_time} (${sched.timezone})` : 'Not set'}
          icon={Clock}
          accent={sched?.trading_enabled ? 'emerald' : 'red'}
        />
        <StatCard
          label="Suspended Accounts"
          value={(c.suspendedUsers || 0) + (c.suspendedBrokers || 0)}
          subtext="Users & Brokers combined"
          icon={AlertTriangle}
          accent={(c.suspendedUsers || 0) + (c.suspendedBrokers || 0) > 0 ? 'amber' : 'emerald'}
        />
      </div>

      {/* Broker-wise trading activity */}
      <div className="arthx-card overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border)] flex items-center justify-between">
          <h2 className="font-display font-bold text-lg">Broker-Wise Trading Activity</h2>
          <Link to="/admin/brokers" className="text-xs font-semibold text-[#16C784] hover:underline">Manage →</Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--surface-elevated)]/60 text-xs uppercase tracking-wider text-[var(--text-muted)]">
                <th className="text-left px-5 py-3">Broker</th>
                <th className="text-center px-4 py-3">Status</th>
                <th className="text-right px-4 py-3">Assigned Users</th>
                <th className="text-right px-4 py-3">Trades Executed</th>
                <th className="text-right px-5 py-3">Total Volume</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)] tabular-nums">
              {(data?.brokerActivity || []).map((b) => (
                <tr key={b.id} className="hover:bg-[var(--surface-elevated)]/40">
                  <td className="px-5 py-3.5">
                    <p className="font-bold">{b.name}</p>
                    <p className="text-xs text-[var(--text-muted)]">{b.email}</p>
                  </td>
                  <td className="px-4 py-3.5 text-center">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${b.status === 'active' ? 'bg-[#16C784]/12 text-[#16C784]' : 'bg-[#EA3943]/15 text-[#EA3943]'}`}>
                      {b.status === 'active' ? 'Active' : 'Suspended'}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-right font-semibold">{b.assignedCount}</td>
                  <td className="px-4 py-3.5 text-right font-semibold">{b.tradeCount}</td>
                  <td className="px-5 py-3.5 text-right font-bold">{formatCurrency(b.tradeVolume, 'INR')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Transactions & Audit Logs */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="arthx-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-base flex items-center gap-2">
              <ArrowLeftRight className="w-4 h-4 text-[#16C784]" /> Recent Trades
            </h3>
            <Link to="/admin/transactions" className="text-xs font-semibold text-[#16C784] hover:underline">View all</Link>
          </div>
          <div className="divide-y divide-[var(--border)]">
            {(data?.recentTransactions || []).length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">No broker trades executed yet.</p>
            ) : (
              (data?.recentTransactions || []).map((tx) => (
                <div key={tx.id} className="py-3 flex items-center justify-between text-xs gap-3">
                  <div>
                    <p className="font-bold">
                      <span className={tx.type === 'BUY' ? 'text-[#16C784]' : 'text-[#EA3943]'}>{tx.type}</span>{' '}
                      {tx.quantity} {tx.stockSymbol}
                    </p>
                    <p className="text-[var(--text-muted)]">{tx.userName} · Broker: {tx.brokerName}</p>
                  </div>
                  <span className="font-bold tabular-nums">{formatCurrency(tx.totalAmount, 'INR')}</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="arthx-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-base flex items-center gap-2">
              <ScrollText className="w-4 h-4 text-[#16C784]" /> Security &amp; Audit Events
            </h3>
            <Link to="/admin/audit-logs" className="text-xs font-semibold text-[#16C784] hover:underline">View all</Link>
          </div>
          <div className="divide-y divide-[var(--border)]">
            {(data?.recentLogs || []).slice(0, 6).map((log) => (
              <div key={log.id} className="py-2.5 flex items-start justify-between text-xs gap-3">
                <div className="min-w-0">
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#16C784]/12 text-[#16C784] mr-1.5">
                    {log.action}
                  </span>
                  <span className="text-[var(--text-muted)]">{log.description}</span>
                </div>
                <span className="text-[10px] text-[var(--text-muted)] whitespace-nowrap">{formatDateTime(log.timestamp)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
