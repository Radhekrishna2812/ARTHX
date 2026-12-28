import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { TrendingUp, TrendingDown } from 'lucide-react';
import { apiRequest } from '../../services/api.js';
import DataSourceBadge from '../../components/common/DataSourceBadge.jsx';
import MiniSparkline from '../../components/charts/MiniSparkline.jsx';
import { LoadingSpinner, ErrorBanner, EmptyState } from '../../components/common/StateFeedback.jsx';
import { formatCompact, formatCurrency, formatPercent } from '../../utils/formatters.js';
import { useLiveSync } from '../../utils/liveSync.js';

export default function MarketMoversPage({ mode = 'gainers' }) {
  const isGainers = mode === 'gainers';
  const [stocks, setStocks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const res = await apiRequest(`/stocks/${isGainers ? 'gainers' : 'losers'}?limit=30`);
      setStocks(res.data || []);
    } catch (err) {
      if (!silent) setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  useLiveSync(() => load({ silent: true }), { intervalMs: 5000 });

  if (loading) return <LoadingSpinner />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div
          className={`w-11 h-11 rounded-2xl flex items-center justify-center ${
            isGainers ? 'bg-[#16C784]/15 text-[#16C784]' : 'bg-[#EA3943]/15 text-[#EA3943]'
          }`}
        >
          {isGainers ? <TrendingUp className="w-6 h-6" /> : <TrendingDown className="w-6 h-6" />}
        </div>
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text)]">
            {isGainers ? 'Top Gainers' : 'Top Losers'}
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            {isGainers ? 'Stocks posting positive percentage movement.' : 'Stocks posting negative percentage movement.'}
          </p>
        </div>
      </div>

      {stocks.length === 0 ? (
        <EmptyState title={`No ${mode} right now`} description="Market movement records will appear once price changes are recorded." />
      ) : (
        <div className="arthx-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-elevated)]/60 text-xs uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="text-left px-5 py-3.5">#</th>
                  <th className="text-left px-4 py-3.5">Stock</th>
                  <th className="text-left px-4 py-3.5">Sector</th>
                  <th className="text-right px-4 py-3.5">Price</th>
                  <th className="text-right px-4 py-3.5">Change %</th>
                  <th className="text-right px-4 py-3.5">Volume</th>
                  <th className="text-center px-4 py-3.5 w-28">Trend</th>
                  <th className="text-center px-5 py-3.5">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {stocks.map((s, i) => (
                  <tr key={s._id} className="hover:bg-[var(--surface-elevated)]/45">
                    <td className="px-5 py-3.5 font-bold text-[var(--text-muted)] tabular-nums">{i + 1}</td>
                    <td className="px-4 py-3.5">
                      <Link to={`/user/stocks/${s.symbol}`} className="hover:text-[#16C784]">
                        <p className="font-bold">{s.symbol}</p>
                        <p className="text-xs text-[var(--text-muted)]">{s.name}</p>
                      </Link>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[var(--text-muted)]">{s.sector}</td>
                    <td className="px-4 py-3.5 text-right font-bold tabular-nums">{formatCurrency(s.currentPrice, s.currency)}</td>
                    <td className="px-4 py-3.5 text-right tabular-nums">
                      <span className={`font-bold ${isGainers ? 'text-[#16C784]' : 'text-[#EA3943]'}`}>
                        {formatPercent(s.changePercent)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right text-xs tabular-nums text-[var(--text-muted)]">{formatCompact(s.volume)}</td>
                    <td className="px-4 py-3.5"><MiniSparkline data={s.sparkline} positive={isGainers} height={28} /></td>
                    <td className="px-5 py-3.5 text-center"><DataSourceBadge source={s.dataSource} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
