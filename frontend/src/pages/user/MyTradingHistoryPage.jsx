import { useEffect, useState } from 'react';
import {
  Wallet,
  Briefcase,
  ArrowDownLeft,
  ArrowUpRight,
  Shield,
  History,
  TrendingUp,
  TrendingDown,
  BarChart3,
} from 'lucide-react';
import { apiRequest } from '../../services/api.js';
import StatCard from '../../components/common/StatCard.jsx';
import { LoadingSpinner, ErrorBanner, EmptyState } from '../../components/common/StateFeedback.jsx';
import {
  formatCurrency,
  formatSignedCurrency,
  formatDateTime,
  formatPercent,
} from '../../utils/formatters.js';
import { useLiveSync } from '../../utils/liveSync.js';

function pnlTextClass(val) {
  const n = Number(val || 0);
  if (n > 0) return 'text-[#16C784]';
  if (n < 0) return 'text-[#EA3943]';
  return 'text-[var(--text-muted)]';
}

function pnlBadgeClass(val) {
  const n = Number(val || 0);
  if (n > 0) return 'bg-[#16C784]/12 text-[#16C784]';
  if (n < 0) return 'bg-[#EA3943]/12 text-[#EA3943]';
  return 'bg-[var(--surface-elevated)] text-[var(--text-muted)]';
}

export default function MyTradingHistoryPage() {
  const [snapshot, setSnapshot] = useState(null);
  const [history, setHistory] = useState([]);
  const [stockFilter, setStockFilter] = useState('ALL');
  const [txFilter, setTxFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const [wRes, hRes] = await Promise.all([
        apiRequest('/trading/my-wallet'),
        apiRequest('/trading/my-history'),
      ]);
      setSnapshot(wRes.data);
      setHistory(hRes.data || []);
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

  if (loading) return <LoadingSpinner label="Loading wallet, portfolio, and profit & loss..." />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  const wallet = snapshot?.wallet || { balance: 0, currency: 'INR' };
  const summary = snapshot?.summary || {
    investedValue: 0,
    currentValue: 0,
    unrealizedPnl: 0,
    unrealizedPnlPercent: 0,
    realizedPnl: 0,
    realizedPnlPercent: 0,
    totalPnl: 0,
    totalPnlPercent: 0,
    totalBoughtAmount: 0,
    totalSoldAmount: 0,
    buyCount: 0,
    sellCount: 0,
    totalTrades: 0,
    winningSells: 0,
    losingSells: 0,
    winRate: 0,
    holdingsCount: 0,
  };
  const portfolio = snapshot?.portfolio || [];
  const stockPnl = snapshot?.stockPnl || [];
  const broker = snapshot?.assignedBroker;

  const filteredStockPnl =
    stockFilter === 'ALL' ? stockPnl : stockPnl.filter((s) => s.status === stockFilter);
  const filteredHistory =
    txFilter === 'ALL' ? history : history.filter((tx) => tx.type === txFilter);

  const netPositive = summary.totalPnl >= 0;

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[#16C784]">View-Only Virtual Trading</p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text)] mt-0.5">
            My Portfolio &amp; Profit / Loss
          </h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Track realized profits &amp; losses after selling stocks, unrealized gains &amp; losses on bought holdings, and every trade executed by your broker.
          </p>
        </div>
        {broker && (
          <div className="arthx-card px-4 py-2.5 flex items-center gap-2.5 text-xs">
            <Shield className="w-4 h-4 text-[#16C784]" />
            <div>
              <p className="text-[var(--text-muted)]">Assigned Broker</p>
              <p className="font-bold text-[var(--text)]">{broker.name}</p>
            </div>
          </div>
        )}
      </div>

      {/* Net P&L Highlight Banner */}
      <div
        className={`arthx-card p-6 border ${
          summary.totalPnl > 0
            ? 'border-[#16C784]/35 bg-gradient-to-r from-[#16C784]/10 via-[var(--surface)] to-[var(--surface)]'
            : summary.totalPnl < 0
            ? 'border-[#EA3943]/35 bg-gradient-to-r from-[#EA3943]/10 via-[var(--surface)] to-[var(--surface)]'
            : 'border-[var(--border)]'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-widest text-[var(--text-muted)] flex items-center gap-1.5">
              {netPositive ? (
                <TrendingUp className="w-4 h-4 text-[#16C784]" />
              ) : (
                <TrendingDown className="w-4 h-4 text-[#EA3943]" />
              )}
              Net Total Profit &amp; Loss (Realized + Unrealized)
            </p>
            <div className="flex flex-wrap items-baseline gap-3 tabular-nums">
              <span className={`font-display text-3xl sm:text-4xl font-extrabold ${pnlTextClass(summary.totalPnl)}`}>
                {formatSignedCurrency(summary.totalPnl, wallet.currency)}
              </span>
              <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${pnlBadgeClass(summary.totalPnl)}`}>
                {formatPercent(summary.totalPnlPercent)}
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Combined result from all completed BUY &amp; SELL trades across open and closed positions.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 lg:gap-6 tabular-nums">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] font-semibold">Total Bought</p>
              <p className="text-base font-bold text-[var(--text)] mt-0.5">
                {formatCurrency(summary.totalBoughtAmount, wallet.currency)}
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">{summary.buyCount} buy order(s)</p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] font-semibold">Total Sold</p>
              <p className="text-base font-bold text-[var(--text)] mt-0.5">
                {formatCurrency(summary.totalSoldAmount, wallet.currency)}
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">{summary.sellCount} sell order(s)</p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] font-semibold">Win / Loss Sells</p>
              <p className="text-base font-bold mt-0.5">
                <span className="text-[#16C784]">{summary.winningSells}W</span>
                <span className="text-[var(--text-muted)] mx-1">/</span>
                <span className="text-[#EA3943]">{summary.losingSells}L</span>
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                {summary.sellCount > 0 ? `${summary.winRate.toFixed(0)}% profitable` : 'No sells yet'}
              </p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] font-semibold">Total Trades</p>
              <p className="text-base font-bold text-[var(--text)] mt-0.5">{summary.totalTrades}</p>
              <p className="text-[11px] text-[var(--text-muted)]">{stockPnl.length} stock(s) traded</p>
            </div>
          </div>
        </div>
      </div>

      {/* Wallet & P&L KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <StatCard
          label="Virtual Wallet Balance"
          value={formatCurrency(wallet.balance, wallet.currency)}
          subtext="Available virtual funds"
          icon={Wallet}
          accent="emerald"
        />
        <StatCard
          label="Portfolio Value"
          value={formatCurrency(summary.currentValue, wallet.currency)}
          subtext={`Invested: ${formatCurrency(summary.investedValue, wallet.currency)}`}
          icon={Briefcase}
          accent="sky"
        />
        <StatCard
          label="Realized P&L (Sold)"
          value={formatSignedCurrency(summary.realizedPnl, wallet.currency)}
          trend={summary.sellCount > 0 ? summary.realizedPnlPercent : null}
          subtext={`${summary.sellCount} completed sell(s)`}
          icon={summary.realizedPnl >= 0 ? ArrowUpRight : ArrowDownLeft}
          accent={summary.realizedPnl >= 0 ? 'emerald' : 'red'}
        />
        <StatCard
          label="Unrealized P&L (Held)"
          value={formatSignedCurrency(summary.unrealizedPnl, wallet.currency)}
          trend={summary.holdingsCount > 0 ? summary.unrealizedPnlPercent : null}
          subtext={`${summary.holdingsCount} open holding(s)`}
          icon={summary.unrealizedPnl >= 0 ? TrendingUp : TrendingDown}
          accent={summary.unrealizedPnl >= 0 ? 'emerald' : 'red'}
        />
      </div>

      {/* Per-Stock P&L Summary (Open + Closed positions) */}
      <div className="arthx-card overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-lg text-[var(--text)] flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-[#16C784]" /> Stock-wise Profit &amp; Loss
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Includes both currently held stocks and stocks you have already sold completely.
            </p>
          </div>
          <div className="flex items-center gap-1.5 bg-[var(--surface-elevated)] p-1 rounded-xl border border-[var(--border)] self-start">
            {[
              { id: 'ALL', label: `All (${stockPnl.length})` },
              { id: 'OPEN', label: `Open (${stockPnl.filter((s) => s.status === 'OPEN').length})` },
              { id: 'CLOSED', label: `Sold Out (${stockPnl.filter((s) => s.status === 'CLOSED').length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStockFilter(tab.id)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                  stockFilter === tab.id
                    ? 'bg-[#16C784] text-[#062116]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
        {filteredStockPnl.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={BarChart3}
              title="No stock P&L records yet"
              description="Once your broker buys or sells a stock on your behalf, realized and unrealized profit & loss per stock will appear here."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-elevated)]/60 text-xs uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="text-left px-5 py-3">Stock</th>
                  <th className="text-center px-3 py-3">Status</th>
                  <th className="text-right px-3 py-3">Bought / Sold</th>
                  <th className="text-right px-3 py-3">Held Qty</th>
                  <th className="text-right px-4 py-3">Avg Buy / Sell</th>
                  <th className="text-right px-4 py-3">Realized P&amp;L</th>
                  <th className="text-right px-4 py-3">Unrealized P&amp;L</th>
                  <th className="text-right px-5 py-3">Net P&amp;L</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)] tabular-nums">
                {filteredStockPnl.map((s) => (
                  <tr key={s.stockId} className="hover:bg-[var(--surface-elevated)]/40">
                    <td className="px-5 py-3.5">
                      <p className="font-bold text-[var(--text)]">{s.symbol}</p>
                      <p className="text-xs text-[var(--text-muted)]">{s.name}</p>
                    </td>
                    <td className="px-3 py-3.5 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          s.status === 'OPEN'
                            ? 'bg-sky-500/12 text-sky-400'
                            : 'bg-[var(--surface-elevated)] text-[var(--text-muted)]'
                        }`}
                      >
                        {s.status === 'OPEN' ? 'Holding' : 'Closed'}
                      </span>
                    </td>
                    <td className="px-3 py-3.5 text-right text-xs">
                      <span className="text-[#16C784] font-semibold">{s.boughtQty}</span>
                      <span className="text-[var(--text-muted)]"> / </span>
                      <span className="text-[#EA3943] font-semibold">{s.soldQty}</span>
                    </td>
                    <td className="px-3 py-3.5 text-right font-bold">{s.currentQty}</td>
                    <td className="px-4 py-3.5 text-right text-xs">
                      <div>{s.avgBuyPrice > 0 ? formatCurrency(s.avgBuyPrice, s.currency) : '—'}</div>
                      <div className="text-[var(--text-muted)]">
                        {s.avgSellPrice > 0 ? formatCurrency(s.avgSellPrice, s.currency) : '—'}
                      </div>
                    </td>
                    <td className={`px-4 py-3.5 text-right font-semibold ${s.soldQty > 0 ? pnlTextClass(s.realizedPnl) : 'text-[var(--text-muted)]'}`}>
                      {s.soldQty > 0 ? (
                        <>
                          <div>{formatSignedCurrency(s.realizedPnl, s.currency)}</div>
                          <div className="text-[11px]">{formatPercent(s.realizedPnlPercent)}</div>
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className={`px-4 py-3.5 text-right font-semibold ${s.currentQty > 0 ? pnlTextClass(s.unrealizedPnl) : 'text-[var(--text-muted)]'}`}>
                      {s.currentQty > 0 ? (
                        <>
                          <div>{formatSignedCurrency(s.unrealizedPnl, s.currency)}</div>
                          <div className="text-[11px]">{formatPercent(s.unrealizedPnlPercent)}</div>
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className={`px-5 py-3.5 text-right font-bold ${pnlTextClass(s.totalPnl)}`}>
                      <div>{formatSignedCurrency(s.totalPnl, s.currency)}</div>
                      <div className="text-[11px] font-semibold">{formatPercent(s.totalPnlPercent)}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Active Portfolio Holdings */}
      <div className="arthx-card overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border)]">
          <h2 className="font-display font-bold text-lg text-[var(--text)]">Current Stock Portfolio</h2>
        </div>
        {portfolio.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={Briefcase}
              title="No active stock holdings"
              description="Only your assigned Broker can execute BUY/SELL trades on your behalf. Purchased stocks will appear here automatically."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-elevated)]/60 text-xs uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="text-left px-5 py-3">Stock</th>
                  <th className="text-right px-4 py-3">Qty</th>
                  <th className="text-right px-4 py-3">Avg Buy Price</th>
                  <th className="text-right px-4 py-3">Current Price</th>
                  <th className="text-right px-4 py-3">Invested</th>
                  <th className="text-right px-4 py-3">Current Value</th>
                  <th className="text-right px-5 py-3">Unrealized P&amp;L</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)] tabular-nums">
                {portfolio.map((h) => (
                  <tr key={h.stockId} className="hover:bg-[var(--surface-elevated)]/40">
                    <td className="px-5 py-3.5">
                      <p className="font-bold text-[var(--text)]">{h.symbol}</p>
                      <p className="text-xs text-[var(--text-muted)]">{h.name}</p>
                    </td>
                    <td className="px-4 py-3.5 text-right font-bold">{h.quantity}</td>
                    <td className="px-4 py-3.5 text-right">{formatCurrency(h.averageBuyPrice, h.currency)}</td>
                    <td className="px-4 py-3.5 text-right font-semibold">{formatCurrency(h.currentPrice, h.currency)}</td>
                    <td className="px-4 py-3.5 text-right text-[var(--text-muted)]">{formatCurrency(h.investedValue, h.currency)}</td>
                    <td className="px-4 py-3.5 text-right font-bold">{formatCurrency(h.currentValue, h.currency)}</td>
                    <td className={`px-5 py-3.5 text-right font-bold ${pnlTextClass(h.pnl)}`}>
                      <div>{formatSignedCurrency(h.pnl, h.currency)}</div>
                      <div className="text-[11px] font-semibold">{formatPercent(h.pnlPercent)}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Transaction History */}
      <div className="arthx-card overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display font-bold text-lg text-[var(--text)] flex items-center gap-2">
            <History className="w-5 h-5 text-[#16C784]" /> Executed Transactions
          </h2>
          <div className="flex items-center gap-1.5 bg-[var(--surface-elevated)] p-1 rounded-xl border border-[var(--border)] self-start">
            {[
              { id: 'ALL', label: `All (${history.length})` },
              { id: 'BUY', label: `BUY (${history.filter((t) => t.type === 'BUY').length})` },
              { id: 'SELL', label: `SELL (${history.filter((t) => t.type === 'SELL').length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTxFilter(tab.id)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                  txFilter === tab.id
                    ? 'bg-[#16C784] text-[#062116]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
        {filteredHistory.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={History}
              title={history.length === 0 ? 'No trades executed yet' : `No ${txFilter} trades found`}
              description="Whenever your assigned Broker buys or sells a stock on your behalf, the complete receipt and profit/loss will appear here immediately."
            />
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {filteredHistory.map((tx) => {
              const isBuy = tx.type === 'BUY';
              const hasRealized = !isBuy && tx.realizedPnl !== null && tx.realizedPnl !== undefined;
              const hasUnrealized = isBuy && tx.unrealizedPnl !== null && tx.unrealizedPnl !== undefined;
              const cur = tx.currency || 'INR';

              return (
                <div
                  key={tx.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[var(--surface-elevated)]/30"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                          isBuy ? 'bg-[#16C784]/15 text-[#16C784]' : 'bg-[#EA3943]/15 text-[#EA3943]'
                        }`}
                      >
                        {tx.type}
                      </span>
                      <span className="font-display font-bold text-base text-[var(--text)]">
                        {tx.stockSymbol} — {tx.stockName}
                      </span>
                      <span className="text-[11px] font-mono text-[var(--text-muted)] px-2 py-0.5 rounded bg-[var(--surface-elevated)]">
                        {tx.transactionCode}
                      </span>
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-sky-500/12 text-sky-400">
                        {tx.status}
                      </span>
                    </div>
                    <p className={`text-xs font-medium ${isBuy ? 'text-[#16C784]' : 'text-[#EA3943]'}`}>
                      {tx.message}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Broker: <strong className="text-[var(--text)]">{tx.brokerName}</strong> · {formatDateTime(tx.executedAt)}
                      {hasRealized && tx.averageBuyPrice !== null && (
                        <>
                          {' '}· Avg Buy: <strong className="text-[var(--text)]">{formatCurrency(tx.averageBuyPrice, cur)}</strong> → Sold: <strong className="text-[var(--text)]">{formatCurrency(tx.executionPrice, cur)}</strong>
                        </>
                      )}
                      {hasUnrealized && tx.currentPrice !== null && (
                        <>
                          {' '}· Bought: <strong className="text-[var(--text)]">{formatCurrency(tx.executionPrice, cur)}</strong> · Current: <strong className="text-[var(--text)]">{formatCurrency(tx.currentPrice, cur)}</strong>
                        </>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 lg:gap-6 shrink-0 tabular-nums">
                    {hasRealized && (
                      <div className={`rounded-xl px-3.5 py-2 text-left lg:text-right border ${
                        tx.realizedPnl > 0
                          ? 'border-[#16C784]/30 bg-[#16C784]/10'
                          : tx.realizedPnl < 0
                          ? 'border-[#EA3943]/30 bg-[#EA3943]/10'
                          : 'border-[var(--border)] bg-[var(--surface-elevated)]'
                      }`}>
                        <p className="text-[10px] uppercase tracking-wider font-bold text-[var(--text-muted)]">
                          Realized {tx.realizedPnl >= 0 ? 'Profit' : 'Loss'}
                        </p>
                        <p className={`text-sm font-extrabold ${pnlTextClass(tx.realizedPnl)}`}>
                          {formatSignedCurrency(tx.realizedPnl, cur)} ({formatPercent(tx.realizedPnlPercent)})
                        </p>
                      </div>
                    )}
                    {hasUnrealized && (
                      <div className={`rounded-xl px-3.5 py-2 text-left lg:text-right border ${
                        tx.unrealizedPnl > 0
                          ? 'border-[#16C784]/25 bg-[#16C784]/[0.06]'
                          : tx.unrealizedPnl < 0
                          ? 'border-[#EA3943]/25 bg-[#EA3943]/[0.06]'
                          : 'border-[var(--border)] bg-[var(--surface-elevated)]'
                      }`}>
                        <p className="text-[10px] uppercase tracking-wider font-bold text-[var(--text-muted)]">
                          vs Current Price
                        </p>
                        <p className={`text-sm font-bold ${pnlTextClass(tx.unrealizedPnl)}`}>
                          {formatSignedCurrency(tx.unrealizedPnl, cur)} ({formatPercent(tx.unrealizedPnlPercent)})
                        </p>
                      </div>
                    )}
                    <div className="text-left lg:text-right space-y-0.5 min-w-[120px]">
                      <p className="text-lg font-display font-extrabold text-[var(--text)]">
                        {formatCurrency(tx.totalAmount, cur)}
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {tx.quantity} share(s) @ {formatCurrency(tx.executionPrice, cur)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
