import { useEffect, useState } from 'react';
import { apiRequest } from '../../services/api.js';
import MarketAreaChart from '../../components/charts/MarketAreaChart.jsx';
import DataSourceBadge from '../../components/common/DataSourceBadge.jsx';
import { LoadingSpinner, ErrorBanner } from '../../components/common/StateFeedback.jsx';
import { formatCompact, formatDate, formatNumber } from '../../utils/formatters.js';

export default function MarketHistoryPage() {
  const [options, setOptions] = useState([]);
  const [symbol, setSymbol] = useState('NIFTY50');
  const [range, setRange] = useState('3M');
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([apiRequest('/indices'), apiRequest('/stocks?limit=100')])
      .then(([idxRes, stRes]) => {
        const idxOpts = (idxRes.data || []).map((i) => ({ symbol: i.symbol, label: `${i.name} (Index)` }));
        const stOpts = (stRes.data || []).map((s) => ({ symbol: s.symbol, label: `${s.symbol} — ${s.name}` }));
        setOptions([...idxOpts, ...stOpts]);
      })
      .catch(() => {});
  }, []);

  const loadHistory = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest(`/market/history?symbol=${encodeURIComponent(symbol)}&range=${range}`);
      setHistory(res.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, range]);

  const first = history[0]?.close ?? 0;
  const last = history[history.length - 1]?.close ?? 0;
  const isUp = last >= first;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text)]">Market History</h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Analyze historical OHLC price records and interactive performance charts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select value={symbol} onChange={(e) => setSymbol(e.target.value)} className="arthx-input w-60">
            {options.map((o) => (
              <option key={o.symbol} value={o.symbol}>{o.label}</option>
            ))}
          </select>
          <div className="flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1">
            {['1W', '1M', '3M', '6M', '1Y'].map((r) => (
              <button
                key={r}
                onClick={() => setRange(r)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                  range === r ? 'bg-[#16C784] text-[#062116]' : 'text-[var(--text-muted)]'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadHistory} />}

      <div className="arthx-card p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display font-bold text-lg">{symbol} Historical Trend ({range})</h2>
          {history[0] && <DataSourceBadge source={history[0].dataSource} />}
        </div>
        {loading ? (
          <LoadingSpinner label="Loading historical chart..." />
        ) : (
          <MarketAreaChart data={history} height={320} positive={isUp} showVolume />
        )}
      </div>

      <div className="arthx-card overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border)]">
          <h3 className="font-display font-bold text-base">OHLC Historical Records</h3>
        </div>
        <div className="overflow-x-auto max-h-[420px]">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-[var(--surface-elevated)] border-b border-[var(--border)] text-xs uppercase tracking-wider text-[var(--text-muted)]">
              <tr>
                <th className="text-left px-5 py-3">Date</th>
                <th className="text-right px-4 py-3">Open</th>
                <th className="text-right px-4 py-3">High</th>
                <th className="text-right px-4 py-3">Low</th>
                <th className="text-right px-4 py-3">Close</th>
                <th className="text-right px-4 py-3">Volume</th>
                <th className="text-center px-5 py-3">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)] tabular-nums">
              {[...history].reverse().map((row) => (
                <tr key={row._id} className="hover:bg-[var(--surface-elevated)]/45">
                  <td className="px-5 py-3 font-medium">{formatDate(row.date)}</td>
                  <td className="px-4 py-3 text-right">{formatNumber(row.open)}</td>
                  <td className="px-4 py-3 text-right text-[#16C784]">{formatNumber(row.high)}</td>
                  <td className="px-4 py-3 text-right text-[#EA3943]">{formatNumber(row.low)}</td>
                  <td className="px-4 py-3 text-right font-bold">{formatNumber(row.close)}</td>
                  <td className="px-4 py-3 text-right text-xs text-[var(--text-muted)]">{formatCompact(row.volume)}</td>
                  <td className="px-5 py-3 text-center"><DataSourceBadge source={row.dataSource} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
