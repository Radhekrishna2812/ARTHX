import { useEffect, useState } from 'react';
import { TrendingUp, TrendingDown } from 'lucide-react';
import { apiRequest } from '../../services/api.js';
import DataSourceBadge from '../../components/common/DataSourceBadge.jsx';
import MiniSparkline from '../../components/charts/MiniSparkline.jsx';
import { LoadingSpinner, ErrorBanner } from '../../components/common/StateFeedback.jsx';
import { formatDateTime, formatNumber, formatPercent } from '../../utils/formatters.js';

export default function UserMarketIndices() {
  const [indices, setIndices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest('/indices?status=active');
      setIndices(res.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) return <LoadingSpinner />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text)]">Market Indices</h1>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Track benchmark and sectoral indices including NIFTY 50, SENSEX, and BANK NIFTY.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {indices.map((idx) => {
          const up = idx.changePercent >= 0;
          return (
            <div key={idx._id} className="arthx-card arthx-card-hover p-6 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold uppercase text-[var(--text-muted)]">{idx.exchange} · {idx.category}</span>
                    <DataSourceBadge source={idx.dataSource} />
                  </div>
                  <h3 className="mt-1 font-display font-bold text-xl text-[var(--text)]">{idx.name}</h3>
                  <p className="text-xs text-[var(--text-muted)]">{idx.symbol}</p>
                </div>
                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${up ? 'bg-[#16C784]/12 text-[#16C784]' : 'bg-[#EA3943]/12 text-[#EA3943]'}`}>
                  {up ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                  {formatPercent(idx.changePercent)}
                </span>
              </div>

              <div className="flex items-end justify-between gap-4">
                <div className="tabular-nums">
                  <p className="text-3xl font-display font-extrabold text-[var(--text)]">{formatNumber(idx.value)}</p>
                  <p className={`text-xs font-semibold mt-0.5 ${up ? 'text-[#16C784]' : 'text-[#EA3943]'}`}>
                    {up ? '+' : ''}{formatNumber(idx.change)} pts
                  </p>
                </div>
                <div className="w-28">
                  <MiniSparkline data={idx.sparkline} positive={up} height={42} />
                </div>
              </div>

              {idx.description && <p className="text-xs text-[var(--text-muted)] leading-relaxed">{idx.description}</p>}

              <div className="pt-3 border-t border-[var(--border)] grid grid-cols-3 gap-2 text-[11px] tabular-nums">
                <div>
                  <p className="text-[var(--text-muted)]">Open</p>
                  <p className="font-semibold">{formatNumber(idx.open)}</p>
                </div>
                <div>
                  <p className="text-[var(--text-muted)]">High</p>
                  <p className="font-semibold">{formatNumber(idx.dayHigh)}</p>
                </div>
                <div>
                  <p className="text-[var(--text-muted)]">Low</p>
                  <p className="font-semibold">{formatNumber(idx.dayLow)}</p>
                </div>
              </div>
              <p className="text-[10px] text-[var(--text-muted)]">Updated {formatDateTime(idx.lastUpdatedAt)}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
