import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  TrendingUp,
  TrendingDown,
  BarChart3,
  ShieldCheck,
  Database,
  BellRing,
  LineChart,
  Building2,
  Newspaper,
  Clock,
  Activity,
  ChevronRight,
} from 'lucide-react';
import { apiRequest } from '../../services/api.js';
import MarketAreaChart from '../../components/charts/MarketAreaChart.jsx';
import MiniSparkline from '../../components/charts/MiniSparkline.jsx';
import DataSourceBadge from '../../components/common/DataSourceBadge.jsx';
import { LoadingSpinner, ErrorBanner } from '../../components/common/StateFeedback.jsx';
import {
  formatCompact,
  formatCurrency,
  formatDateTime,
  formatNumber,
  formatPercent,
  formatRelativeTime,
} from '../../utils/formatters.js';
import { useLiveSync } from '../../utils/liveSync.js';

const FEATURES = [
  {
    icon: LineChart,
    title: 'Interactive Market Analytics',
    description: 'Explore historical OHLC charts, volume profiles, sparklines, and sector performance across listed equities.',
  },
  {
    icon: ShieldCheck,
    title: 'Role-Based Governance',
    description: 'Strict separation between read-only User dashboards and full-access Broker management consoles enforced at the API layer.',
  },
  {
    icon: Database,
    title: 'Verified Provenance Labels',
    description: 'Every single quote, index, and history candle clearly identifies whether it is Live, Delayed, Historical, Simulated, or Manual.',
  },
  {
    icon: BellRing,
    title: 'Broker Announcements & Logs',
    description: 'Publish targeted market announcements while keeping immutable audit trails of every broker create, update, and delete.',
  },
];

export default function HomePage() {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [chartRange, setChartRange] = useState('3M');
  const [chartData, setChartData] = useState([]);

  const fetchOverview = async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const res = await apiRequest('/market/overview');
      setOverview(res.data);
      if (!silent || chartRange === '3M') {
        setChartData(res.data.benchmarkHistory || []);
      }
    } catch (err) {
      if (!silent) setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useLiveSync(() => fetchOverview({ silent: true }), { intervalMs: 5000 });

  const handleRangeChange = async (range) => {
    setChartRange(range);
    const symbol = overview?.primaryIndex?.symbol || 'NIFTY50';
    try {
      const res = await apiRequest(`/market/history?symbol=${symbol}&range=${range}`);
      setChartData(res.data || []);
    } catch {
      // retain previous chart data on range fetch failure
    }
  };

  const primaryIndex = overview?.primaryIndex;
  const isHeroPositive = (primaryIndex?.changePercent ?? 0) >= 0;

  return (
    <div className="space-y-20">
      {/* HERO SECTION */}
      <section className="relative overflow-hidden border-b border-[var(--border)] arthx-grid-bg">
        <div className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-[900px] h-[420px] rounded-full bg-[#16C784]/12 blur-[120px]" />
        <div className="pointer-events-none absolute top-40 -right-24 w-[420px] h-[360px] rounded-full bg-sky-500/10 blur-[110px]" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24 grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6 animate-slide-up">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#16C784]/35 bg-[#16C784]/10 px-3.5 py-1.5 text-xs font-semibold text-[#16C784]">
              <Activity className="w-3.5 h-3.5" />
              Smarter Insights. Better Market Visibility.
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[54px] font-extrabold tracking-tight leading-[1.08] text-[var(--text)]">
              Institutional Stock Market{' '}
              <span className="bg-gradient-to-r from-[#16C784] via-emerald-300 to-teal-300 bg-clip-text text-transparent">
                Intelligence
              </span>{' '}
              &amp; Management
            </h1>

            <p className="text-base sm:text-lg text-[var(--text-muted)] leading-relaxed max-w-xl">
              ARTHX unifies live-ready stock listings, benchmark indices, interactive historical charts, company profiles, and broker-governed market operations inside one sleek fintech platform.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <Link to="/stocks" className="arthx-btn-primary px-6 py-3 text-sm">
                Explore Stock Listings
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link to="/register" className="arthx-btn-secondary px-6 py-3 text-sm">
                Create Free Account
              </Link>
            </div>

            <div className="pt-4 grid grid-cols-3 gap-5 max-w-md border-t border-[var(--border)]">
              <div>
                <p className="text-2xl font-display font-bold text-[var(--text)] tabular-nums">
                  {overview?.summary?.totalStocks ?? '—'}
                </p>
                <p className="text-xs text-[var(--text-muted)]">Listed Stocks</p>
              </div>
              <div>
                <p className="text-2xl font-display font-bold text-[var(--text)] tabular-nums">
                  {overview?.summary?.totalCompanies ?? '—'}
                </p>
                <p className="text-xs text-[var(--text-muted)]">Companies</p>
              </div>
              <div>
                <p className="text-2xl font-display font-bold text-[var(--text)] tabular-nums">
                  {overview?.indices?.length ?? '—'}
                </p>
                <p className="text-xs text-[var(--text-muted)]">Market Indices</p>
              </div>
            </div>
          </div>

          {/* Hero Interactive Visualization Card */}
          <div className="lg:col-span-6 animate-slide-up">
            <div className="arthx-card p-5 sm:p-6 shadow-2xl relative overflow-hidden">
              <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      {primaryIndex?.exchange || 'NSE'} Benchmark
                    </span>
                    <DataSourceBadge source={primaryIndex?.dataSource || overview?.activeDataMode || 'simulated'} />
                  </div>
                  <h3 className="text-xl font-display font-bold text-[var(--text)]">
                    {primaryIndex?.name || 'NIFTY 50'}
                  </h3>
                  <div className="flex items-baseline gap-3 mt-1 tabular-nums">
                    <span className="text-2xl sm:text-3xl font-extrabold text-[var(--text)]">
                      {primaryIndex ? formatNumber(primaryIndex.value) : '—'}
                    </span>
                    {primaryIndex && (
                      <span
                        className={`text-sm font-semibold ${
                          isHeroPositive ? 'text-[#16C784]' : 'text-[#EA3943]'
                        }`}
                      >
                        {isHeroPositive ? '+' : ''}
                        {formatNumber(primaryIndex.change)} ({formatPercent(primaryIndex.changePercent)})
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-1">
                  {['1W', '1M', '3M'].map((r) => (
                    <button
                      key={r}
                      onClick={() => handleRangeChange(r)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                        chartRange === r
                          ? 'bg-[#16C784] text-[#062116]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              {loading ? (
                <LoadingSpinner label="Loading market chart..." className="py-16" />
              ) : (
                <MarketAreaChart data={chartData} height={260} positive={isHeroPositive} />
              )}

              <div className="mt-4 pt-3 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  Updated {formatDateTime(primaryIndex?.lastUpdatedAt || overview?.lastSyncedAt)}
                </span>
                <span className="capitalize">
                  Session: <strong className="text-[var(--text)]">{overview?.marketStatus || 'closed'}</strong>
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-20">
        {error && <ErrorBanner message={error} onRetry={fetchOverview} />}

        {/* LIVE MARKET OVERVIEW & INDICES */}
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[#16C784]">Market Overview</p>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[var(--text)]">
                Key Market Indices
              </h2>
            </div>
            <Link to="/market-overview" className="inline-flex items-center gap-1 text-sm font-semibold text-[#16C784] hover:underline">
              Full market overview <ChevronRight className="w-4 h-4" />
            </Link>
          </div>

          {!overview?.providerStatus?.connected && overview && (
            <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong className="font-semibold">Transparency Notice:</strong>{' '}
                {overview.providerStatus?.message}
              </span>
              <DataSourceBadge source={overview.activeDataMode || 'simulated'} />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {(overview?.indices || []).map((idx) => {
              const pos = idx.changePercent >= 0;
              return (
                <div key={idx._id} className="arthx-card arthx-card-hover p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[var(--text-muted)]">{idx.exchange}</span>
                        <DataSourceBadge source={idx.dataSource} />
                      </div>
                      <h3 className="mt-1 text-lg font-display font-bold text-[var(--text)]">{idx.name}</h3>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${
                        pos ? 'bg-[#16C784]/12 text-[#16C784]' : 'bg-[#EA3943]/12 text-[#EA3943]'
                      }`}
                    >
                      {pos ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                      {formatPercent(idx.changePercent)}
                    </span>
                  </div>
                  <div className="mt-4 flex items-end justify-between gap-4">
                    <div>
                      <p className="text-2xl font-display font-extrabold tabular-nums text-[var(--text)]">
                        {formatNumber(idx.value)}
                      </p>
                      <p className={`text-xs font-semibold tabular-nums mt-0.5 ${pos ? 'text-[#16C784]' : 'text-[#EA3943]'}`}>
                        {pos ? '+' : ''}
                        {formatNumber(idx.change)} pts
                      </p>
                    </div>
                    <div className="w-28">
                      <MiniSparkline data={idx.sparkline} positive={pos} height={40} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* TOP GAINERS & LOSERS */}
        <section className="grid lg:grid-cols-2 gap-6">
          <div className="arthx-card p-6">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#16C784]/15 text-[#16C784] flex items-center justify-center">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-lg text-[var(--text)]">Top Gainers</h3>
                  <p className="text-xs text-[var(--text-muted)]">Positive price momentum</p>
                </div>
              </div>
              <Link to="/stocks?mover=gainers" className="text-xs font-semibold text-[#16C784] hover:underline">
                View all
              </Link>
            </div>
            <div className="divide-y divide-[var(--border)]">
              {(overview?.gainers || []).slice(0, 5).map((stock) => (
                <Link
                  key={stock._id}
                  to={`/stocks/${stock.symbol}`}
                  className="py-3.5 flex items-center justify-between gap-4 hover:bg-[var(--surface-elevated)]/60 -mx-2 px-2 rounded-xl transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-[var(--text)]">{stock.symbol}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-elevated)] text-[var(--text-muted)]">
                        {stock.exchange}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-muted)] truncate">{stock.name}</p>
                  </div>
                  <div className="text-right tabular-nums shrink-0">
                    <p className="font-bold text-sm text-[var(--text)]">
                      {formatCurrency(stock.currentPrice, stock.currency)}
                    </p>
                    <p className="text-xs font-semibold text-[#16C784]">{formatPercent(stock.changePercent)}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          <div className="arthx-card p-6">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#EA3943]/15 text-[#EA3943] flex items-center justify-center">
                  <TrendingDown className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-lg text-[var(--text)]">Top Losers</h3>
                  <p className="text-xs text-[var(--text-muted)]">Declining session counters</p>
                </div>
              </div>
              <Link to="/stocks?mover=losers" className="text-xs font-semibold text-[#EA3943] hover:underline">
                View all
              </Link>
            </div>
            <div className="divide-y divide-[var(--border)]">
              {(overview?.losers || []).slice(0, 5).map((stock) => (
                <Link
                  key={stock._id}
                  to={`/stocks/${stock.symbol}`}
                  className="py-3.5 flex items-center justify-between gap-4 hover:bg-[var(--surface-elevated)]/60 -mx-2 px-2 rounded-xl transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-[var(--text)]">{stock.symbol}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-elevated)] text-[var(--text-muted)]">
                        {stock.exchange}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-muted)] truncate">{stock.name}</p>
                  </div>
                  <div className="text-right tabular-nums shrink-0">
                    <p className="font-bold text-sm text-[var(--text)]">
                      {formatCurrency(stock.currentPrice, stock.currency)}
                    </p>
                    <p className="text-xs font-semibold text-[#EA3943]">{formatPercent(stock.changePercent)}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* FEATURED COMPANIES */}
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[#16C784]">Featured Equities</p>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[var(--text)]">
                Featured Companies
              </h2>
            </div>
            <Link to="/companies" className="inline-flex items-center gap-1 text-sm font-semibold text-[#16C784] hover:underline">
              Browse company directory <ChevronRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {(overview?.featuredStocks || []).slice(0, 8).map((stock) => {
              const pos = stock.changePercent >= 0;
              return (
                <Link
                  key={stock._id}
                  to={`/stocks/${stock.symbol}`}
                  className="arthx-card arthx-card-hover p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-10 h-10 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border)] flex items-center justify-center font-display font-extrabold text-xs text-[#16C784]">
                      {stock.symbol.slice(0, 3)}
                    </div>
                    <DataSourceBadge source={stock.dataSource} />
                  </div>
                  <div>
                    <h4 className="font-bold text-sm text-[var(--text)]">{stock.symbol}</h4>
                    <p className="text-xs text-[var(--text-muted)] line-clamp-1 mt-0.5">{stock.name}</p>
                    <p className="text-[11px] text-[var(--text-muted)] mt-1">{stock.sector}</p>
                  </div>
                  <div className="pt-3 border-t border-[var(--border)] flex items-end justify-between gap-2">
                    <div className="tabular-nums">
                      <p className="font-bold text-base text-[var(--text)]">
                        {formatCurrency(stock.currentPrice, stock.currency)}
                      </p>
                      <p className={`text-xs font-semibold ${pos ? 'text-[#16C784]' : 'text-[#EA3943]'}`}>
                        {formatPercent(stock.changePercent)}
                      </p>
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                      Vol {formatCompact(stock.volume)}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* MARKET NEWS */}
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[#16C784]">Editorial & Briefs</p>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[var(--text)]">
                Latest Market News
              </h2>
            </div>
            <Link to="/news" className="inline-flex items-center gap-1 text-sm font-semibold text-[#16C784] hover:underline">
              Read all news <ChevronRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {(overview?.latestNews || []).map((item) => (
              <Link
                key={item._id}
                to="/news"
                className="arthx-card arthx-card-hover p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#16C784]/12 text-[#16C784]">
                      {item.category}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)]">{formatRelativeTime(item.publishedAt)}</span>
                  </div>
                  <h3 className="font-display font-bold text-sm leading-snug text-[var(--text)] line-clamp-3">
                    {item.title}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] mt-2 line-clamp-3 leading-relaxed">
                    {item.summary}
                  </p>
                </div>
                <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                  <span className="inline-flex items-center gap-1">
                    <Newspaper className="w-3.5 h-3.5" />
                    {item.source}
                  </span>
                  <span className="capitalize font-medium">{item.sentiment}</span>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* PLATFORM FEATURES */}
        <section className="space-y-8">
          <div className="text-center max-w-2xl mx-auto">
            <p className="text-xs font-bold uppercase tracking-widest text-[#16C784]">Built For Clarity</p>
            <h2 className="mt-2 font-display text-2xl sm:text-4xl font-bold text-[var(--text)]">
              Why Teams Choose ARTHX
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[var(--text-muted)]">
              A complete separation of market consumption and broker data stewardship — engineered with modern fintech standards.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {FEATURES.map(({ icon: Icon, title, description }) => (
              <div key={title} className="arthx-card arthx-card-hover p-6 space-y-4">
                <div className="w-11 h-11 rounded-2xl bg-[#16C784]/12 border border-[#16C784]/25 text-[#16C784] flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-display font-bold text-base text-[var(--text)]">{title}</h3>
                <p className="text-sm text-[var(--text-muted)] leading-relaxed">{description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* CTA BANNER */}
        <section className="rounded-3xl border border-[#16C784]/25 bg-gradient-to-br from-[#101827] via-[#152236] to-[#0E2421] p-8 sm:p-12 text-center relative overflow-hidden">
          <div className="relative z-10 max-w-2xl mx-auto space-y-5">
            <h2 className="font-display text-2xl sm:text-4xl font-extrabold text-white">
              Ready for Better Market Visibility?
            </h2>
            <p className="text-sm sm:text-base text-slate-300">
              Sign in as a User for personalized read-only market watchlists, or as a Broker to manage listings, companies, indices, news, and analytics.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link to="/register" className="arthx-btn-primary px-6 py-3">
                Get Started Free
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-600 px-6 py-3 text-sm font-semibold text-white hover:border-[#16C784] transition-colors"
              >
                Broker / User Sign In
              </Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
