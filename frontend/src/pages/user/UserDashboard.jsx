import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LineChart, TrendingUp, TrendingDown, BarChart3, Bookmark, ArrowRight, Eye, Wallet } from 'lucide-react';
import { apiRequest } from '../../services/api.js';
import StatCard from '../../components/common/StatCard.jsx';
import DataSourceBadge from '../../components/common/DataSourceBadge.jsx';
import MarketAreaChart from '../../components/charts/MarketAreaChart.jsx';
import MiniSparkline from '../../components/charts/MiniSparkline.jsx';
import { LoadingSpinner, ErrorBanner } from '../../components/common/StateFeedback.jsx';
import { formatCurrency, formatSignedCurrency, formatNumber, formatPercent } from '../../utils/formatters.js';
import { useLiveSync } from '../../utils/liveSync.js';

export default function UserDashboard() {
  const [overview, setOverview] = useState(null);
  const [watchlistCount, setWatchlistCount] = useState(0);
  const [tradingSnapshot, setTradingSnapshot] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const [ov, wl, tr] = await Promise.all([
        apiRequest('/market/overview'),
        apiRequest('/watchlists').catch(() => ({ data: { stockIds: [] } })),
        apiRequest('/trading/my-wallet').catch(() => ({ data: null })),
      ]);
      setOverview(ov.data);
      setWatchlistCount(wl?.data?.stockIds?.length || 0);
      setTradingSnapshot(tr?.data || null);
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

  if (loading) return <LoadingSpinner />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  const summary = overview?.summary || {};
  const primary = overview?.primaryIndex;
  const pos = (primary?.changePercent ?? 0) >= 0;

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-400">
              <Eye className="w-3.5 h-3.5" /> Read-Only Market Access
            </span>
            <DataSourceBadge source={overview?.activeDataMode || 'simulated'} />
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text)]">User Dashboard</h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Monitor indices, top movers, and historical price charts in real time.
          </p>
        </div>
        <Link to="/user/stocks" className="arthx-btn-primary text-xs py-2.5">
          Explore Stock Market <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <StatCard
          label="Total Listed Stocks"
          value={summary.totalStocks || 0}
          subtext={`${summary.totalCompanies || 0} companies`}
          icon={LineChart}
          accent="emerald"
        />
        <StatCard
          label="Market Indices"
          value={overview?.indices?.length || 0}
          subtext={`Session: ${(overview?.marketStatus || 'closed').toUpperCase()}`}
          icon={BarChart3}
          accent="sky"
        />
        <StatCard
          label="Gainers vs Losers"
          value={`${summary.advancing || 0} / ${summary.declining || 0}`}
          subtext="Advancing vs declining"
          icon={TrendingUp}
          accent="emerald"
        />
        <StatCard
          label="My Watchlist"
          value={watchlistCount}
          subtext="Saved stocks tracked"
          icon={Bookmark}
          accent="violet"
        />
      </div>

      {/* My Portfolio & P&L Quick Summary */}
      {tradingSnapshot && (() => {
        const w = tradingSnapshot.wallet || { balance: 0, currency: 'INR' };
        const ps = tradingSnapshot.summary || {
          totalPnl: 0,
          totalPnlPercent: 0,
          realizedPnl: 0,
          realizedPnlPercent: 0,
          unrealizedPnl: 0,
          unrealizedPnlPercent: 0,
          currentValue: 0,
          holdingsCount: 0,
          sellCount: 0,
          buyCount: 0,
        };
        const pnlColor = (v) => (v > 0 ? 'text-[#16C784]' : v < 0 ? 'text-[#EA3943]' : 'text-[var(--text)]');
        return (
          <div className="arthx-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#16C784]" />
                <h2 className="font-display font-bold text-base text-[var(--text)]">My Profit &amp; Loss Summary</h2>
              </div>
              <Link to="/user/trading-history" className="text-xs font-semibold text-[#16C784] hover:underline flex items-center gap-1">
                Full P&amp;L Breakdown <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)]/55 p-3.5">
                <p className="text-[11px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">Net Total P&amp;L</p>
                <p className={`text-lg font-display font-extrabold mt-1 ${pnlColor(ps.totalPnl)}`}>
                  {formatSignedCurrency(ps.totalPnl, w.currency)}
                </p>
                <p className={`text-[11px] font-semibold ${pnlColor(ps.totalPnl)}`}>
                  {formatPercent(ps.totalPnlPercent)}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)]/55 p-3.5">
                <p className="text-[11px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">Realized P&amp;L (Sold)</p>
                <p className={`text-lg font-display font-extrabold mt-1 ${pnlColor(ps.realizedPnl)}`}>
                  {formatSignedCurrency(ps.realizedPnl, w.currency)}
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">{ps.sellCount || 0} sell trade(s)</p>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)]/55 p-3.5">
                <p className="text-[11px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">Unrealized P&amp;L (Held)</p>
                <p className={`text-lg font-display font-extrabold mt-1 ${pnlColor(ps.unrealizedPnl)}`}>
                  {formatSignedCurrency(ps.unrealizedPnl, w.currency)}
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">{ps.holdingsCount || 0} open holding(s)</p>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)]/55 p-3.5">
                <p className="text-[11px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">Wallet / Portfolio</p>
                <p className="text-lg font-display font-extrabold mt-1 text-[var(--text)]">
                  {formatCurrency(w.balance, w.currency)}
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Held: {formatCurrency(ps.currentValue, w.currency)}
                </p>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Benchmark Chart + Indices */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 arthx-card p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Benchmark Performance
              </p>
              <h2 className="text-xl font-display font-bold text-[var(--text)] mt-0.5">
                {primary?.name || 'NIFTY 50'}
              </h2>
              {primary && (
                <div className="flex items-baseline gap-3 mt-1 tabular-nums">
                  <span className="text-2xl font-extrabold">{formatNumber(primary.value)}</span>
                  <span className={`text-xs font-bold ${pos ? 'text-[#16C784]' : 'text-[#EA3943]'}`}>
                    {formatPercent(primary.changePercent)}
                  </span>
                </div>
              )}
            </div>
            <Link to="/user/history" className="text-xs font-semibold text-[#16C784] hover:underline">
              Open Market History →
            </Link>
          </div>
          <MarketAreaChart data={overview?.benchmarkHistory || []} height={280} positive={pos} showVolume />
        </div>

        <div className="lg:col-span-4 arthx-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-base">Market Indices</h3>
            <Link to="/user/indices" className="text-xs font-semibold text-[#16C784] hover:underline">
              View all
            </Link>
          </div>
          <div className="space-y-2.5">
            {(overview?.indices || []).slice(0, 5).map((idx) => {
              const up = idx.changePercent >= 0;
              return (
                <div
                  key={idx._id}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)]/55 p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-sm truncate">{idx.name}</p>
                    <p className="text-[11px] text-[var(--text-muted)] tabular-nums">{formatNumber(idx.value)}</p>
                  </div>
                  <div className="w-16 shrink-0">
                    <MiniSparkline data={idx.sparkline} positive={up} height={26} />
                  </div>
                  <span className={`text-xs font-bold tabular-nums shrink-0 ${up ? 'text-[#16C784]' : 'text-[#EA3943]'}`}>
                    {formatPercent(idx.changePercent)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Top Gainers & Losers */}
      <div className="grid md:grid-cols-2 gap-6">
        <div className="arthx-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display font-bold text-base flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#16C784]" /> Top Gainers
            </h3>
            <Link to="/user/gainers" className="text-xs font-semibold text-[#16C784] hover:underline">See all</Link>
          </div>
          <div className="divide-y divide-[var(--border)]">
            {(overview?.gainers || []).slice(0, 5).map((s) => (
              <Link key={s._id} to={`/user/stocks/${s.symbol}`} className="py-3 flex items-center justify-between hover:bg-[var(--surface-elevated)]/50 px-2 -mx-2 rounded-xl">
                <div>
                  <p className="font-bold text-sm">{s.symbol}</p>
                  <p className="text-xs text-[var(--text-muted)]">{s.name}</p>
                </div>
                <div className="text-right tabular-nums">
                  <p className="font-bold text-sm">{formatCurrency(s.currentPrice, s.currency)}</p>
                  <p className="text-xs font-semibold text-[#16C784]">{formatPercent(s.changePercent)}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>

        <div className="arthx-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display font-bold text-base flex items-center gap-2">
              <TrendingDown className="w-4 h-4 text-[#EA3943]" /> Top Losers
            </h3>
            <Link to="/user/losers" className="text-xs font-semibold text-[#EA3943] hover:underline">See all</Link>
          </div>
          <div className="divide-y divide-[var(--border)]">
            {(overview?.losers || []).slice(0, 5).map((s) => (
              <Link key={s._id} to={`/user/stocks/${s.symbol}`} className="py-3 flex items-center justify-between hover:bg-[var(--surface-elevated)]/50 px-2 -mx-2 rounded-xl">
                <div>
                  <p className="font-bold text-sm">{s.symbol}</p>
                  <p className="text-xs text-[var(--text-muted)]">{s.name}</p>
                </div>
                <div className="text-right tabular-nums">
                  <p className="font-bold text-sm">{formatCurrency(s.currentPrice, s.currency)}</p>
                  <p className="text-xs font-semibold text-[#EA3943]">{formatPercent(s.changePercent)}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
