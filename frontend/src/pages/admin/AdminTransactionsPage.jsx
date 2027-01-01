import { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Search,
  FileSpreadsheet,
  FileDown,
  TrendingUp,
  TrendingDown,
  BarChart3,
  Users,
  RotateCcw,
} from 'lucide-react';
import { apiRequest, apiDownloadFile } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import Modal from '../../components/common/Modal.jsx';
import { LoadingSpinner, ErrorBanner, EmptyState } from '../../components/common/StateFeedback.jsx';
import { formatCurrency, formatSignedCurrency, formatPercent, formatDateTime } from '../../utils/formatters.js';
import { useLiveSync } from '../../utils/liveSync.js';

const EMPTY_FILTERS = { userId: '', brokerId: '', type: '', stock: '', from: '', to: '' };

function buildQueryParams(filters, extra = {}) {
  const qs = new URLSearchParams();
  if (filters.userId) qs.set('userId', filters.userId);
  if (filters.brokerId) qs.set('brokerId', filters.brokerId);
  if (filters.type) qs.set('type', filters.type);
  if (filters.stock.trim()) qs.set('stock', filters.stock.trim());
  if (filters.from) qs.set('from', filters.from);
  if (filters.to) qs.set('to', filters.to);
  Object.entries(extra).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  });
  return qs;
}

export default function AdminTransactionsPage() {
  const toast = useToast();
  const [report, setReport] = useState({
    summary: null,
    transactions: [],
    stockSummary: [],
    userSummary: [],
  });
  const [brokers, setBrokers] = useState([]);
  const [users, setUsers] = useState([]);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [activeTab, setActiveTab] = useState('transactions');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState('');
  const [activeTx, setActiveTx] = useState(null);

  const load = async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const qs = buildQueryParams(filters);
      const requests = [apiRequest(`/admin/pnl?${qs.toString()}`)];
      if (!silent || brokers.length === 0) requests.push(apiRequest('/admin/brokers'));
      if (!silent || users.length === 0) requests.push(apiRequest('/admin/users'));

      const [pnlRes, bRes, uRes] = await Promise.all(requests);
      setReport(
        pnlRes?.data || { summary: null, transactions: [], stockSummary: [], userSummary: [] }
      );
      if (bRes) setBrokers(bRes.data || []);
      if (uRes) setUsers(uRes.data || []);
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
  }, [filters]);

  useLiveSync(() => load({ silent: true }), {
    intervalMs: 6000,
    enabled: !activeTx && !exporting,
  });

  const handleExport = async (format) => {
    setExporting(format);
    try {
      const dateTag = new Date().toISOString().slice(0, 10);
      const qs = buildQueryParams(filters, { format, section: activeTab });
      const fallback =
        format === 'csv'
          ? `arthx-pnl-${activeTab}-${dateTag}.csv`
          : `arthx-pnl-report-${dateTag}.xlsx`;
      await apiDownloadFile(`/admin/pnl/export?${qs.toString()}`, fallback, 'admin');
      toast.success(
        format === 'xlsx'
          ? 'Excel Profit & Loss report downloaded (.xlsx).'
          : `CSV Profit & Loss report downloaded (${activeTab}).`
      );
    } catch (err) {
      toast.error(err.message);
    } finally {
      setExporting('');
    }
  };

  const hasFilters = Object.values(filters).some(Boolean);
  const s = report.summary || {};
  const txs = report.transactions || [];
  const stocks = report.stockSummary || [];
  const userRows = report.userSummary || [];

  const pnlColor = (val) =>
    Number(val) > 0
      ? 'text-[#16C784]'
      : Number(val) < 0
      ? 'text-[#EA3943]'
      : 'text-[var(--text-muted)]';

  return (
    <div className="space-y-6">
      {/* Header + Export Buttons */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold">
            Transactions &amp; Profit / Loss
          </h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Inspect BUY and SELL profit &amp; loss across every stock, user, and broker — export as Excel (.xlsx) or CSV (.csv).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={Boolean(exporting)}
            onClick={() => handleExport('xlsx')}
            className="arthx-btn-primary text-xs py-2.5 px-4 disabled:opacity-60"
            title="Download full multi-sheet Excel workbook (Summary, Transactions, By Stock, By User)"
          >
            <FileSpreadsheet className="w-4 h-4" />
            {exporting === 'xlsx' ? 'Exporting...' : 'Export Excel (.xlsx)'}
          </button>
          <button
            type="button"
            disabled={Boolean(exporting)}
            onClick={() => handleExport('csv')}
            className="arthx-btn-secondary text-xs py-2.5 px-4 disabled:opacity-60"
            title={`Download current "${activeTab}" view as CSV`}
          >
            <FileDown className="w-4 h-4" />
            {exporting === 'csv'
              ? 'Exporting...'
              : `Export CSV (${activeTab === 'transactions' ? 'Trades' : activeTab === 'stocks' ? 'Stocks' : 'Users'})`}
          </button>
        </div>
      </div>

      {/* P&L Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
        <div className="arthx-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            <span>Realized P&amp;L (SELLs)</span>
            {(s.realizedPnl || 0) >= 0 ? (
              <TrendingUp className="w-4 h-4 text-[#16C784]" />
            ) : (
              <TrendingDown className="w-4 h-4 text-[#EA3943]" />
            )}
          </div>
          <p className={`font-display text-2xl font-extrabold mt-2 ${pnlColor(s.realizedPnl || 0)}`}>
            {formatSignedCurrency(s.realizedPnl || 0, 'INR')}
          </p>
          <p className="text-[11px] text-[var(--text-muted)] mt-1">
            {formatPercent(s.realizedPnlPercent || 0)} · {s.sellCount || 0} SELL trade(s)
          </p>
        </div>

        <div className="arthx-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            <span>Unrealized P&amp;L (Open)</span>
            {(s.unrealizedPnl || 0) >= 0 ? (
              <TrendingUp className="w-4 h-4 text-[#16C784]" />
            ) : (
              <TrendingDown className="w-4 h-4 text-[#EA3943]" />
            )}
          </div>
          <p className={`font-display text-2xl font-extrabold mt-2 ${pnlColor(s.unrealizedPnl || 0)}`}>
            {formatSignedCurrency(s.unrealizedPnl || 0, 'INR')}
          </p>
          <p className="text-[11px] text-[var(--text-muted)] mt-1">
            {formatPercent(s.unrealizedPnlPercent || 0)} · Invested {formatCurrency(s.investedValue || 0, 'INR')}
          </p>
        </div>

        <div className="arthx-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            <span>Net Total P&amp;L</span>
            <BarChart3 className="w-4 h-4 text-[#16C784]" />
          </div>
          <p className={`font-display text-2xl font-extrabold mt-2 ${pnlColor(s.totalPnl || 0)}`}>
            {formatSignedCurrency(s.totalPnl || 0, 'INR')}
          </p>
          <p className="text-[11px] text-[var(--text-muted)] mt-1">
            {formatPercent(s.totalPnlPercent || 0)} overall return
          </p>
        </div>

        <div className="arthx-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            <span>Trades &amp; Win Rate</span>
            <ArrowLeftRight className="w-4 h-4 text-sky-400" />
          </div>
          <p className="font-display text-2xl font-extrabold mt-2 text-[var(--text)]">
            {s.totalTrades || 0}{' '}
            <span className="text-sm font-semibold text-[#16C784]">
              ({Number(s.winRate || 0).toFixed(1)}% win)
            </span>
          </p>
          <p className="text-[11px] text-[var(--text-muted)] mt-1">
            {s.buyCount || 0} BUY · {s.sellCount || 0} SELL ({s.winningSells || 0}W / {s.losingSells || 0}L)
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="arthx-card p-4 space-y-3">
        <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={filters.stock}
              onChange={(e) => setFilters({ ...filters, stock: e.target.value })}
              placeholder="Stock symbol..."
              className="arthx-input pl-10"
            />
          </div>
          <select
            value={filters.userId}
            onChange={(e) => setFilters({ ...filters, userId: e.target.value })}
            className="arthx-input"
          >
            <option value="">All Users</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
          <select
            value={filters.brokerId}
            onChange={(e) => setFilters({ ...filters, brokerId: e.target.value })}
            className="arthx-input"
          >
            <option value="">All Brokers</option>
            {brokers.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <select
            value={filters.type}
            onChange={(e) => setFilters({ ...filters, type: e.target.value })}
            className="arthx-input"
          >
            <option value="">BUY &amp; SELL</option>
            <option value="BUY">BUY Only</option>
            <option value="SELL">SELL Only</option>
          </select>
          <input
            type="date"
            value={filters.from}
            onChange={(e) => setFilters({ ...filters, from: e.target.value })}
            className="arthx-input"
          />
          <input
            type="date"
            value={filters.to}
            onChange={(e) => setFilters({ ...filters, to: e.target.value })}
            className="arthx-input"
          />
        </div>
        {hasFilters && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setFilters(EMPTY_FILTERS)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[#16C784] transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Filters
            </button>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'transactions', label: `BUY / SELL Trades (${txs.length})`, icon: ArrowLeftRight },
          { id: 'stocks', label: `By Stock (${stocks.length})`, icon: BarChart3 },
          { id: 'users', label: `By User (${userRows.length})`, icon: Users },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border transition-colors ${
              activeTab === id
                ? 'bg-[#16C784]/15 text-[#16C784] border-[#16C784]/35'
                : 'bg-[var(--surface-elevated)] text-[var(--text-muted)] border-[var(--border)] hover:text-[var(--text)]'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingSpinner />
      ) : activeTab === 'transactions' ? (
        txs.length === 0 ? (
          <EmptyState
            icon={ArrowLeftRight}
            title="No transactions found"
            description="Executed broker trades will appear here."
          />
        ) : (
          <div className="arthx-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface-elevated)]/60 text-xs uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="text-left px-5 py-3">TX Code</th>
                    <th className="text-left px-4 py-3">User</th>
                    <th className="text-left px-4 py-3">Broker</th>
                    <th className="text-left px-4 py-3">Stock</th>
                    <th className="text-center px-4 py-3">Type</th>
                    <th className="text-right px-4 py-3">Qty</th>
                    <th className="text-right px-4 py-3">Exec Price</th>
                    <th className="text-right px-4 py-3">Total</th>
                    <th className="text-right px-4 py-3">Avg Buy / Cost</th>
                    <th className="text-right px-4 py-3">Profit / Loss</th>
                    <th className="text-right px-5 py-3">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)] tabular-nums">
                  {txs.map((tx) => {
                    const hasRealized =
                      tx.type === 'SELL' && tx.realizedPnl !== null && tx.realizedPnl !== undefined;
                    const hasUnrealized =
                      tx.type === 'BUY' &&
                      tx.unrealizedPnl !== null &&
                      tx.unrealizedPnl !== undefined;
                    return (
                      <tr
                        key={tx.id}
                        onClick={() => setActiveTx(tx)}
                        className="cursor-pointer hover:bg-[var(--surface-elevated)]/45"
                      >
                        <td className="px-5 py-3.5 font-mono text-xs whitespace-nowrap">
                          {tx.transactionCode}
                        </td>
                        <td className="px-4 py-3.5 text-xs font-semibold">{tx.userName}</td>
                        <td className="px-4 py-3.5 text-xs">{tx.brokerName}</td>
                        <td className="px-4 py-3.5 font-bold">{tx.stockSymbol}</td>
                        <td className="px-4 py-3.5 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              tx.type === 'BUY'
                                ? 'bg-[#16C784]/15 text-[#16C784]'
                                : 'bg-[#EA3943]/15 text-[#EA3943]'
                            }`}
                          >
                            {tx.type}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right">{tx.quantity}</td>
                        <td className="px-4 py-3.5 text-right text-xs">
                          {formatCurrency(tx.executionPrice, 'INR')}
                        </td>
                        <td className="px-4 py-3.5 text-right font-bold">
                          {formatCurrency(tx.totalAmount, 'INR')}
                        </td>
                        <td className="px-4 py-3.5 text-right text-xs text-[var(--text-muted)]">
                          {tx.averageBuyPrice !== null && tx.averageBuyPrice !== undefined ? (
                            <div>
                              <div>{formatCurrency(tx.averageBuyPrice, 'INR')}</div>
                              {tx.type === 'SELL' && tx.costBasis !== null && tx.costBasis !== undefined && (
                                <div className="text-[10px]">
                                  Cost {formatCurrency(tx.costBasis, 'INR')}
                                </div>
                              )}
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right text-xs whitespace-nowrap">
                          {hasRealized ? (
                            <div>
                              <div className={`font-bold ${pnlColor(tx.realizedPnl)}`}>
                                {formatSignedCurrency(tx.realizedPnl, 'INR')}
                              </div>
                              <div className={`text-[10px] font-semibold ${pnlColor(tx.realizedPnl)}`}>
                                Realized · {formatPercent(tx.realizedPnlPercent || 0)}
                              </div>
                            </div>
                          ) : hasUnrealized ? (
                            <div>
                              <div className={`font-semibold ${pnlColor(tx.unrealizedPnl)}`}>
                                {formatSignedCurrency(tx.unrealizedPnl, 'INR')}
                              </div>
                              <div className={`text-[10px] opacity-85 ${pnlColor(tx.unrealizedPnl)}`}>
                                vs Live · {formatPercent(tx.unrealizedPnlPercent || 0)}
                              </div>
                            </div>
                          ) : (
                            <span className="text-[var(--text-muted)]">—</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right text-xs text-[var(--text-muted)] whitespace-nowrap">
                          {formatDateTime(tx.executedAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : activeTab === 'stocks' ? (
        stocks.length === 0 ? (
          <EmptyState
            icon={BarChart3}
            title="No stock P&L data"
            description="Adjust filters or execute trades to view per-stock profit and loss."
          />
        ) : (
          <div className="arthx-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface-elevated)]/60 text-xs uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="text-left px-5 py-3">Stock</th>
                    <th className="text-center px-4 py-3">Status</th>
                    <th className="text-right px-4 py-3">Trades (B/S)</th>
                    <th className="text-right px-4 py-3">Qty (B / S / Open)</th>
                    <th className="text-right px-4 py-3">Bought Value</th>
                    <th className="text-right px-4 py-3">Sold Value</th>
                    <th className="text-right px-4 py-3">Realized P&amp;L</th>
                    <th className="text-right px-4 py-3">Unrealized P&amp;L</th>
                    <th className="text-right px-5 py-3">Net Total P&amp;L</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)] tabular-nums">
                  {stocks.map((st) => (
                    <tr key={st.stockId} className="hover:bg-[var(--surface-elevated)]/45">
                      <td className="px-5 py-3.5">
                        <p className="font-bold">{st.symbol}</p>
                        <p className="text-xs text-[var(--text-muted)] line-clamp-1">{st.name}</p>
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            st.status === 'OPEN'
                              ? 'bg-[#16C784]/12 text-[#16C784]'
                              : 'bg-slate-500/15 text-[var(--text-muted)]'
                          }`}
                        >
                          {st.status}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right text-xs">
                        {st.buyCount} / {st.sellCount}
                      </td>
                      <td className="px-4 py-3.5 text-right text-xs text-[var(--text-muted)]">
                        {st.boughtQty} / {st.soldQty} / <strong className="text-[var(--text)]">{st.openQty}</strong>
                      </td>
                      <td className="px-4 py-3.5 text-right text-xs">
                        {formatCurrency(st.totalBoughtAmount, 'INR')}
                      </td>
                      <td className="px-4 py-3.5 text-right text-xs">
                        {formatCurrency(st.totalSoldAmount, 'INR')}
                      </td>
                      <td className="px-4 py-3.5 text-right text-xs whitespace-nowrap">
                        <div className={`font-bold ${pnlColor(st.realizedPnl)}`}>
                          {formatSignedCurrency(st.realizedPnl, 'INR')}
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)]">
                          {formatPercent(st.realizedPnlPercent)}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right text-xs whitespace-nowrap">
                        <div className={`font-bold ${pnlColor(st.unrealizedPnl)}`}>
                          {formatSignedCurrency(st.unrealizedPnl, 'INR')}
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)]">
                          {formatPercent(st.unrealizedPnlPercent)}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className={`font-bold ${pnlColor(st.totalPnl)}`}>
                          {formatSignedCurrency(st.totalPnl, 'INR')}
                        </div>
                        <div className={`text-[10px] font-semibold ${pnlColor(st.totalPnl)}`}>
                          {formatPercent(st.totalPnlPercent)}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : userRows.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No user P&L data"
          description="Adjust filters or execute trades to view per-user profit and loss."
        />
      ) : (
        <div className="arthx-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-elevated)]/60 text-xs uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="text-left px-5 py-3">User</th>
                  <th className="text-left px-4 py-3">Assigned Broker</th>
                  <th className="text-right px-4 py-3">Trades (B/S)</th>
                  <th className="text-right px-4 py-3">Bought / Sold</th>
                  <th className="text-right px-4 py-3">Realized P&amp;L</th>
                  <th className="text-right px-4 py-3">Unrealized P&amp;L</th>
                  <th className="text-right px-4 py-3">Net Total P&amp;L</th>
                  <th className="text-right px-5 py-3">Win Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)] tabular-nums">
                {userRows.map((u) => (
                  <tr key={u.userId} className="hover:bg-[var(--surface-elevated)]/45">
                    <td className="px-5 py-3.5 font-bold">{u.userName}</td>
                    <td className="px-4 py-3.5 text-xs">{u.brokerName}</td>
                    <td className="px-4 py-3.5 text-right text-xs">
                      {u.buyCount} / {u.sellCount}
                    </td>
                    <td className="px-4 py-3.5 text-right text-xs">
                      <div>{formatCurrency(u.totalBoughtAmount, 'INR')}</div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {formatCurrency(u.totalSoldAmount, 'INR')}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right text-xs whitespace-nowrap">
                      <div className={`font-bold ${pnlColor(u.realizedPnl)}`}>
                        {formatSignedCurrency(u.realizedPnl, 'INR')}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {formatPercent(u.realizedPnlPercent)}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right text-xs whitespace-nowrap">
                      <div className={`font-bold ${pnlColor(u.unrealizedPnl)}`}>
                        {formatSignedCurrency(u.unrealizedPnl, 'INR')}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {formatPercent(u.unrealizedPnlPercent)}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className={`font-bold ${pnlColor(u.totalPnl)}`}>
                        {formatSignedCurrency(u.totalPnl, 'INR')}
                      </div>
                      <div className={`text-[10px] font-semibold ${pnlColor(u.totalPnl)}`}>
                        {formatPercent(u.totalPnlPercent)}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-right text-xs font-semibold">
                      {u.sellCount > 0 ? `${Number(u.winRate || 0).toFixed(1)}%` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        isOpen={Boolean(activeTx)}
        onClose={() => setActiveTx(null)}
        title={`Transaction ${activeTx?.transactionCode || ''}`}
        size="sm"
      >
        {activeTx && (
          <div className="space-y-2.5 text-sm">
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">User</span>
              <strong>{activeTx.userName}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Broker</span>
              <strong>{activeTx.brokerName}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Stock</span>
              <strong>
                {activeTx.stockSymbol} — {activeTx.stockName}
              </strong>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Type</span>
              <strong className={activeTx.type === 'BUY' ? 'text-[#16C784]' : 'text-[#EA3943]'}>
                {activeTx.type}
              </strong>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Quantity</span>
              <strong>{activeTx.quantity}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Execution Price</span>
              <strong>{formatCurrency(activeTx.executionPrice, 'INR')}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Total Amount</span>
              <strong>{formatCurrency(activeTx.totalAmount, 'INR')}</strong>
            </div>
            {activeTx.type === 'SELL' &&
              activeTx.realizedPnl !== null &&
              activeTx.realizedPnl !== undefined && (
                <>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">Avg Buy Price</span>
                    <strong>{formatCurrency(activeTx.averageBuyPrice, 'INR')}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">Cost Basis</span>
                    <strong>{formatCurrency(activeTx.costBasis, 'INR')}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">
                      Realized {activeTx.realizedPnl >= 0 ? 'Profit' : 'Loss'}
                    </span>
                    <strong
                      className={activeTx.realizedPnl >= 0 ? 'text-[#16C784]' : 'text-[#EA3943]'}
                    >
                      {formatSignedCurrency(activeTx.realizedPnl, 'INR')} (
                      {formatPercent(activeTx.realizedPnlPercent)})
                    </strong>
                  </div>
                </>
              )}
            {activeTx.type === 'BUY' &&
              activeTx.unrealizedPnl !== null &&
              activeTx.unrealizedPnl !== undefined && (
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">vs Current Price</span>
                  <strong
                    className={activeTx.unrealizedPnl >= 0 ? 'text-[#16C784]' : 'text-[#EA3943]'}
                  >
                    {formatSignedCurrency(activeTx.unrealizedPnl, 'INR')} (
                    {formatPercent(activeTx.unrealizedPnlPercent)})
                  </strong>
                </div>
              )}
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Date &amp; Time</span>
              <span>{formatDateTime(activeTx.executedAt)}</span>
            </div>
            {activeTx.note && (
              <div className="pt-2 border-t border-[var(--border)] text-xs text-[var(--text-muted)]">
                Note: {activeTx.note}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
