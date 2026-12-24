import { useEffect, useState } from 'react';
import { Download, FileBarChart2, Users, LineChart, Building2, BarChart3 } from 'lucide-react';
import { apiRequest, apiDownloadCsv } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import SectorBarChart from '../../components/charts/SectorBarChart.jsx';
import DataDistributionPie from '../../components/charts/DataDistributionPie.jsx';
import { LoadingSpinner, ErrorBanner } from '../../components/common/StateFeedback.jsx';

export default function ReportsAnalyticsPage() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest('/reports/dashboard');
      setData(res.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const exportCsv = async (type) => {
    setDownloading(type);
    try {
      await apiDownloadCsv(`/reports/export/${type}`, `arthx-${type}-report.csv`);
      toast.success(`Exported ${type} report as CSV.`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDownloading('');
    }
  };

  if (loading) return <LoadingSpinner />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  const counts = data?.counts || {};
  const exchangePie = (data?.exchangeStats || []).map((e) => ({ name: e.exchange, value: e.count }));
  const sourcePie = Object.entries(data?.dataSourceBreakdown || {}).map(([name, value]) => ({
    name: name.toUpperCase(),
    value,
  }));

  const EXPORT_CARDS = [
    { type: 'stocks', title: 'Stock Listings Report', desc: `${counts.totalStocks || 0} stocks with price, change, volume & provenance.`, icon: LineChart },
    { type: 'companies', title: 'Company Directory Report', desc: `${counts.totalCompanies || 0} corporate profiles, CEOs, sectors & market cap.`, icon: Building2 },
    { type: 'users', title: 'User Accounts Report', desc: `${counts.totalUsers || 0} registered user accounts & activity timestamps.`, icon: Users },
    { type: 'market', title: 'Market Indices Report', desc: `${counts.totalIndices || 0} tracked benchmark and sectoral indices.`, icon: BarChart3 },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold">Reports &amp; Analytics</h1>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Inspect cross-platform statistics and export formula-safe CSV reports directly from MongoDB.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {EXPORT_CARDS.map(({ type, title, desc, icon: Icon }) => (
          <div key={type} className="arthx-card p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#16C784]/12 text-[#16C784] flex items-center justify-center">
                <Icon className="w-5 h-5" />
              </div>
              <h3 className="font-display font-bold text-base">{title}</h3>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">{desc}</p>
            </div>
            <button
              onClick={() => exportCsv(type)}
              disabled={downloading === type}
              className="arthx-btn-secondary w-full text-xs py-2"
            >
              <Download className="w-3.5 h-3.5" />
              {downloading === type ? 'Exporting...' : 'Export CSV'}
            </button>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 arthx-card p-6">
          <h2 className="font-display font-bold text-lg mb-1 flex items-center gap-2">
            <FileBarChart2 className="w-5 h-5 text-[#16C784]" /> Listings per Sector
          </h2>
          <p className="text-xs text-[var(--text-muted)] mb-5">Number of stock records grouped by sector</p>
          <SectorBarChart data={data?.sectorStats || []} dataKey="count" unit="" height={280} />
        </div>
        <div className="lg:col-span-3 arthx-card p-6">
          <h2 className="font-display font-bold text-lg mb-1">By Exchange</h2>
          <p className="text-xs text-[var(--text-muted)] mb-4">Stock listing share</p>
          <DataDistributionPie data={exchangePie} height={260} />
        </div>
        <div className="lg:col-span-3 arthx-card p-6">
          <h2 className="font-display font-bold text-lg mb-1">By Data Source</h2>
          <p className="text-xs text-[var(--text-muted)] mb-4">Transparency mix</p>
          <DataDistributionPie data={sourcePie} height={260} />
        </div>
      </div>
    </div>
  );
}
