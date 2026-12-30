import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, TrendingUp, TrendingDown, BarChart3, Clock, Globe2 } from 'lucide-react';
import { apiRequest } from '../../services/api.js';
import StatCard from '../../components/common/StatCard.jsx';
import DataSourceBadge from '../../components/common/DataSourceBadge.jsx';
import MarketAreaChart from '../../components/charts/MarketAreaChart.jsx';
import SectorBarChart from '../../components/charts/SectorBarChart.jsx';
import MiniSparkline from '../../components/charts/MiniSparkline.jsx';
import { LoadingSpinner, ErrorBanner } from '../../components/common/StateFeedback.jsx';
import { formatCompact, formatCurrency, formatDateTime, formatNumber, formatPercent } from '../../utils/formatters.js';
import { useLiveSync } from '../../utils/liveSync.js';

export default function MarketOverviewPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedSymbol, setSelectedSymbol] = useState('NIFTY50');
  const [history, setHistory] = useState([]);
  const [range, setRange] = useState('3M');

  const loadOverview = async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const res = await apiRequest('/market/overview');
      setData(res.data);
      if (!silent) {
        setHistory(res.data.benchmarkHistory || []);
        if (res.data.primaryIndex?.symbol) setSelectedSymbol(res.data.primaryIndex.symbol);
      } else {
        const histRes = await apiRequest(`/market/history?symbol=${selectedSymbol}&range=${range}`).catch(() => null);
        if (histRes?.data?.length) setHistory(histRes.data);
      }
    } catch (err) {
      if (!silent) setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  useLiveSync(() => loadOverview({ silent: true }), { intervalMs: 5000 });

  const loadHistory = async (symbol, r) => {
    setSelectedSymbol(symbol);
    setRange(r);
    try {
      const res = await apiRequest(`/market/history?symbol=${symbol}&range=${r}`);
      setHistory(res.data || []);
    } catch {
      // keep existing
    }
  };

  if (loading) return <div className="max-w-7xl mx-auto px-4 py-12"><LoadingSpinner /></div>;
  if (error) return <div className="max-w-7xl mx-auto px-4 py-12"><ErrorBanner message={error} onRetry={loadOverview} /></div>;

  const summary = data?.summary || {};
  const activeIndex = data?.indices?.find((i) => i.symbol === selectedSymbol) || data?.primaryIndex;
  const pos = (activeIndex?.changePercent ?? 0) >= 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-bold uppercase tracking-widest text-[#16C784]">Live-Ready Snapshot</span>
            <DataSourceBadge source={data?.activeDataMode || 'simulated'} size="sm" />
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[var(--text)]">Market Overview</h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">{data?.statusMessage}</p>
        </div>
        <div className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5" />
          Last Updated: {formatDateTime(data?.lastSyncedAt)}
        </div>
      </div>

      {/* KPI Breadth */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <StatCard
          label="Market Session"
          value={(data?.marketStatus || 'closed').toUpperCase()}
          subtext={`${data?.exchanges?.length || 0} configured exchanges`}
          icon={Activity}
          accent={data?.marketStatus === 'open' ? 'emerald' : 'amber'}
        />
        <StatCard
          label="Advancing Stocks"
          value={summary.advancing || 0}
          subtext={`Out of ${summary.totalStocks || 0} listed`}
          icon={TrendingUp}
          accent="emerald"
        />
        <StatCard
          label="Declining Stocks"
          value={summary.declining || 0}
          subtext={`${summary.unchanged || 0} unchanged`}
          icon={TrendingDown}
          accent="red"
        />
        <StatCard
          label="Total Session Volume"
          value={formatCompact(summary.totalVolume || 0)}
          subtext={`Avg move ${formatPercent(summary.avgChangePercent || 0)}`}
          icon={BarChart3}
          accent="sky"
        />
      </div>

      {/* Benchmark Chart */}
      <div className="arthx-card p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {(data?.indices || []).map((idx) => (
              <button
                key={idx._id}
                onClick={() => loadHistory(idx.symbol, range)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                  selectedSymbol === idx.symbol
                    ? 'bg-[#16C784] text-[#062116]'
                    : 'bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                {idx.name}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-1 self-start">
            {['1W', '1M', '3M', '6M', '1Y'].map((r) => (
              <button
                key={r}
                onClick={() => loadHistory(selectedSymbol, r)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                  range === r ? 'bg-[#16C784] text-[#062116]' : 'text-[var(--text-muted)]'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        {activeIndex && (
          <div className="flex flex-wrap items-baseline gap-4">
            <h2 className="text-2xl font-display font-bold text-[var(--text)]">{activeIndex.name}</h2>
            <span className="text-3xl font-display font-extrabold tabular-nums text-[var(--text)]">
              {formatNumber(activeIndex.value)}
            </span>
            <span className={`text-sm font-bold tabular-nums ${pos ? 'text-[#16C784]' : 'text-[#EA3943]'}`}>
              {pos ? '+' : ''}
              {formatNumber(activeIndex.change)} ({formatPercent(activeIndex.changePercent)})
            </span>
            <DataSourceBadge source={activeIndex.dataSource} />
          </div>
        )}

        <MarketAreaChart data={history} height={320} positive={pos} showVolume />
      </div>

      {/* Sector Performance & Exchanges */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 arthx-card p-6">
          <h3 className="font-display font-bold text-lg text-[var(--text)] mb-1">Sector Performance</h3>
          <p className="text-xs text-[var(--text-muted)] mb-5">Average session change across listed sectors</p>
          <SectorBarChart data={data?.sectorBreakdown || []} height={280} />
        </div>

        <div className="lg:col-span-5 arthx-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Globe2 className="w-5 h-5 text-[#16C784]" />
            <h3 className="font-display font-bold text-lg text-[var(--text)]">Exchange Schedules</h3>
          </div>
          <div className="space-y-3">
            {(data?.exchanges || []).map((ex) => (
              <div
                key={ex.code}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)]/60 p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm text-[var(--text)]">
                    {ex.code} · {ex.country}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      ex.status === 'open'
                        ? 'bg-[#16C784]/15 text-[#16C784]'
                        : 'bg-slate-500/15 text-[var(--text-muted)]'
                    }`}
                  >
                    {ex.status}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-muted)] mt-1">{ex.name}</p>
                <p className="text-[11px] text-[var(--text-muted)] mt-2 tabular-nums">
                  Hours: {ex.openTime} – {ex.closeTime} ({ex.timezone}) · {ex.currency}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Indices Summary Table */}
      <div className="arthx-card overflow-hidden">
        <div className="p-5 border-b border-[var(--border)]">
          <h3 className="font-display font-bold text-lg text-[var(--text)]">All Tracked Indices</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--surface-elevated)]/50 text-xs uppercase tracking-wider text-[var(--text-muted)]">
                <th className="text-left px-5 py-3">Index</th>
                <th className="text-left px-5 py-3">Exchange</th>
                <th className="text-right px-5 py-3">Value</th>
                <th className="text-right px-5 py-3">Change</th>
                <th className="text-center px-5 py-3 w-28">Trend</th>
                <th className="text-center px-5 py-3">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {(data?.indices || []).map((idx) => {
                const isUp = idx.changePercent >= 0;
                return (
                  <tr key={idx._id} className="hover:bg-[var(--surface-elevated)]/40">
                    <td className="px-5 py-3.5">
                      <p className="font-bold text-[var(--text)]">{idx.name}</p>
                      <p className="text-xs text-[var(--text-muted)]">{idx.symbol}</p>
                    </td>
                    <td className="px-5 py-3.5 text-xs font-semibold text-[var(--text-muted)]">{idx.exchange}</td>
                    <td className="px-5 py-3.5 text-right font-bold tabular-nums">{formatNumber(idx.value)}</td>
                    <td className={`px-5 py-3.5 text-right font-semibold tabular-nums ${isUp ? 'text-[#16C784]' : 'text-[#EA3943]'}`}>
                      {formatPercent(idx.changePercent)}
                    </td>
                    <td className="px-5 py-3.5">
                      <MiniSparkline data={idx.sparkline} positive={isUp} height={28} />
                    </td>
                    <td className="px-5 py-3.5 text-center">
                      <DataSourceBadge source={idx.dataSource} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Movers Quick Links */}
      <div className="grid md:grid-cols-2 gap-6">
        {[
          { title: 'Leading Gainers', list: data?.gainers || [], color: 'text-[#16C784]' },
          { title: 'Leading Decliners', list: data?.losers || [], color: 'text-[#EA3943]' },
        ].map((group) => (
          <div key={group.title} className="arthx-card p-5">
            <h3 className="font-display font-bold text-base mb-4 text-[var(--text)]">{group.title}</h3>
            <div className="space-y-2.5">
              {group.list.slice(0, 4).map((s) => (
                <Link
                  key={s._id}
                  to={`/stocks/${s.symbol}`}
                  className="flex items-center justify-between p-2.5 rounded-xl hover:bg-[var(--surface-elevated)] transition-colors"
                >
                  <div>
                    <p className="font-bold text-sm text-[var(--text)]">{s.symbol}</p>
                    <p className="text-xs text-[var(--text-muted)]">{s.sector}</p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="text-sm font-bold">{formatCurrency(s.currentPrice, s.currency)}</p>
                    <p className={`text-xs font-semibold ${group.color}`}>{formatPercent(s.changePercent)}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
