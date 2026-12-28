import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Shield,
  Building2,
  LineChart,
  BarChart3,
  Newspaper,
  Activity,
  FileBarChart2,
  ScrollText,
  ArrowRight,
} from 'lucide-react';
import { apiRequest } from '../../services/api.js';
import StatCard from '../../components/common/StatCard.jsx';
import SectorBarChart from '../../components/charts/SectorBarChart.jsx';
import DataDistributionPie from '../../components/charts/DataDistributionPie.jsx';
import { LoadingSpinner, ErrorBanner } from '../../components/common/StateFeedback.jsx';
import { formatDateTime, formatPercent } from '../../utils/formatters.js';
import { useLiveSync } from '../../utils/liveSync.js';

export default function BrokerDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const res = await apiRequest('/reports/dashboard');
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

  if (loading) return <LoadingSpinner label="Loading Broker console metrics..." />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  const counts = data?.counts || {};
  const sourcePie = Object.entries(data?.dataSourceBreakdown || {}).map(([name, value]) => ({
    name: name.toUpperCase(),
    value,
  }));

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[#16C784]">Broker Command Center</p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text)] mt-0.5">
            Broker Dashboard
          </h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Platform-wide inventory, account governance, market statistics, and recent broker activities.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/broker/buy" className="arthx-btn-primary text-xs py-2">
            Buy Shares
          </Link>
          <Link to="/broker/sell" className="arthx-btn-danger text-xs py-2">
            Sell Shares
          </Link>
          <Link to="/broker/stocks" className="arthx-btn-secondary text-xs py-2">
            Manage Stocks
          </Link>
          <Link to="/broker/reports" className="arthx-btn-secondary text-xs py-2">
            <FileBarChart2 className="w-3.5 h-3.5" /> Export Reports
          </Link>
        </div>
      </div>

      {/* Primary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <StatCard
          label="Registered Users"
          value={counts.totalUsers || 0}
          subtext={`${counts.activeUsers || 0} active accounts`}
          icon={Users}
          accent="sky"
        />
        <StatCard
          label="Active Brokers"
          value={counts.totalBrokers || 0}
          subtext={`${counts.activeBrokers || 0} enabled`}
          icon={Shield}
          accent="emerald"
        />
        <StatCard
          label="Listed Companies"
          value={counts.totalCompanies || 0}
          subtext="Verified corporate profiles"
          icon={Building2}
          accent="violet"
        />
        <StatCard
          label="Listed Stocks"
          value={counts.totalStocks || 0}
          subtext={`${counts.gainersCount || 0} up · ${counts.losersCount || 0} down`}
          icon={LineChart}
          accent="emerald"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <StatCard
          label="Market Indices"
          value={counts.totalIndices || 0}
          subtext="Benchmark & sectoral"
          icon={BarChart3}
          accent="amber"
        />
        <StatCard
          label="Market News"
          value={counts.publishedNews || 0}
          subtext={`${counts.draftNews || 0} unpublished draft(s)`}
          icon={Newspaper}
          accent="sky"
        />
        <StatCard
          label="Price Records"
          value={counts.totalPriceRecords || 0}
          subtext={`${counts.activeNotifications || 0} active announcements`}
          icon={Activity}
          accent="emerald"
        />
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 arthx-card p-6">
          <h2 className="font-display font-bold text-lg mb-1">Sector Distribution &amp; Performance</h2>
          <p className="text-xs text-[var(--text-muted)] mb-5">Average percentage change across listed sectors</p>
          <SectorBarChart data={data?.sectorStats || []} dataKey="avgChangePercent" height={280} />
        </div>
        <div className="lg:col-span-4 arthx-card p-6">
          <h2 className="font-display font-bold text-lg mb-1">Stock Data Sources</h2>
          <p className="text-xs text-[var(--text-muted)] mb-5">Provenance label breakdown</p>
          <DataDistributionPie data={sourcePie} height={280} />
        </div>
      </div>

      {/* Top Movers + Recent Logs */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 arthx-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-lg flex items-center gap-2">
              <ScrollText className="w-5 h-5 text-[#16C784]" /> Recent Broker Activities
            </h3>
            <Link to="/broker/activity-logs" className="text-xs font-semibold text-[#16C784] hover:underline flex items-center gap-1">
              View full audit log <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-[var(--border)]">
            {(data?.recentLogs || []).length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-8 text-center">No broker activity recorded yet.</p>
            ) : (
              (data?.recentLogs || []).slice(0, 7).map((log) => (
                <div key={log._id} className="py-3 flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md font-bold text-[10px] bg-[#16C784]/12 text-[#16C784]">
                        {log.action}
                      </span>
                      <span className="font-semibold text-[var(--text)] capitalize">{log.entityType}</span>
                    </div>
                    <p className="text-[var(--text-muted)] mt-1">{log.description}</p>
                    <p className="text-[10px] text-[var(--text-muted)] mt-0.5">By {log.brokerName}</p>
                  </div>
                  <span className="text-[10px] text-[var(--text-muted)] whitespace-nowrap">
                    {formatDateTime(log.timestamp)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-5 arthx-card p-6 space-y-5">
          <div>
            <h3 className="font-display font-bold text-base mb-3 text-[#16C784]">Leading Gainers</h3>
            <div className="space-y-2">
              {(data?.topGainers || []).slice(0, 4).map((s) => (
                <div key={s._id} className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-[var(--surface-elevated)]/60">
                  <span className="font-bold">{s.symbol}</span>
                  <span className="font-bold text-[#16C784] tabular-nums">{formatPercent(s.changePercent)}</span>
                </div>
              ))}
            </div>
          </div>
          <div>
            <h3 className="font-display font-bold text-base mb-3 text-[#EA3943]">Leading Losers</h3>
            <div className="space-y-2">
              {(data?.topLosers || []).slice(0, 4).map((s) => (
                <div key={s._id} className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-[var(--surface-elevated)]/60">
                  <span className="font-bold">{s.symbol}</span>
                  <span className="font-bold text-[#EA3943] tabular-nums">{formatPercent(s.changePercent)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
