import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, ArrowUpDown, Filter, Eye } from 'lucide-react';
import { apiRequest } from '../../services/api.js';
import DataSourceBadge from '../../components/common/DataSourceBadge.jsx';
import MiniSparkline from '../../components/charts/MiniSparkline.jsx';
import { LoadingSpinner, ErrorBanner, EmptyState } from '../../components/common/StateFeedback.jsx';
import { formatCompact, formatCurrency, formatPercent, formatRelativeTime } from '../../utils/formatters.js';
import { useLiveSync } from '../../utils/liveSync.js';

export default function StockListingsPage({ baseDetailPath = '/stocks', heading = 'Stock Listings', subheading = 'Browse, search, filter, and inspect listed equities across supported exchanges.' }) {
  const [searchParams] = useSearchParams();
  const [stocks, setStocks] = useState([]);
  const [filters, setFilters] = useState({ exchanges: [], sectors: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [exchange, setExchange] = useState('all');
  const [sector, setSector] = useState('all');
  const [sort, setSort] = useState('marketCap_desc');
  const [mover, setMover] = useState(searchParams.get('mover') || 'all');

  const fetchStocks = async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (exchange !== 'all') qs.set('exchange', exchange);
      if (sector !== 'all') qs.set('sector', sector);
      if (sort) qs.set('sort', sort);
      if (mover !== 'all') qs.set('mover', mover);
      qs.set('limit', '100');

      const res = await apiRequest(`/stocks?${qs.toString()}`);
      setStocks(res.data || []);
      if (res.filters) setFilters(res.filters);
    } catch (err) {
      if (!silent) setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => fetchStocks(), 220);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, exchange, sector, sort, mover]);

  useLiveSync(() => fetchStocks({ silent: true }), { intervalMs: 5000 });

  return (
    <div className={baseDetailPath === '/stocks' ? 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6' : 'space-y-6'}>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text)]">{heading}</h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">{subheading}</p>
        </div>
        <div className="flex items-center gap-2">
          {['all', 'gainers', 'losers'].map((m) => (
            <button
              key={m}
              onClick={() => setMover(m)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold capitalize transition-colors ${
                mover === m
                  ? m === 'losers'
                    ? 'bg-[#EA3943] text-white'
                    : 'bg-[#16C784] text-[#062116]'
                  : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)]'
              }`}
            >
              {m === 'all' ? 'All Stocks' : m}
            </button>
          ))}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="arthx-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search symbol or company..."
            className="arthx-input pl-10"
          />
        </div>

        <div className="relative">
          <Filter className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <select value={exchange} onChange={(e) => setExchange(e.target.value)} className="arthx-input pl-10">
            <option value="all">All Exchanges</option>
            {filters.exchanges.map((ex) => (
              <option key={ex} value={ex}>{ex}</option>
            ))}
          </select>
        </div>

        <select value={sector} onChange={(e) => setSector(e.target.value)} className="arthx-input">
          <option value="all">All Sectors</option>
          {filters.sectors.map((sec) => (
            <option key={sec} value={sec}>{sec}</option>
          ))}
        </select>

        <div className="relative">
          <ArrowUpDown className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <select value={sort} onChange={(e) => setSort(e.target.value)} className="arthx-input pl-10">
            <option value="marketCap_desc">Market Cap (High → Low)</option>
            <option value="price_desc">Price (High → Low)</option>
            <option value="price_asc">Price (Low → High)</option>
            <option value="change_desc">Change % (Gainers First)</option>
            <option value="change_asc">Change % (Losers First)</option>
            <option value="volume_desc">Volume (Highest)</option>
            <option value="symbol">Symbol (A → Z)</option>
          </select>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={fetchStocks} />}

      {loading ? (
        <LoadingSpinner label="Loading stock listings..." />
      ) : stocks.length === 0 ? (
        <EmptyState
          title="No stocks match your filters"
          description="Try clearing your search query or switching to All Exchanges and All Sectors."
        />
      ) : (
        <div className="arthx-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-elevated)]/60 text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="text-left px-5 py-3.5 font-semibold">Stock</th>
                  <th className="text-left px-4 py-3.5 font-semibold">Exchange</th>
                  <th className="text-left px-4 py-3.5 font-semibold">Sector</th>
                  <th className="text-right px-4 py-3.5 font-semibold">Price</th>
                  <th className="text-right px-4 py-3.5 font-semibold">Change</th>
                  <th className="text-right px-4 py-3.5 font-semibold">Volume</th>
                  <th className="text-center px-4 py-3.5 font-semibold w-28">Trend</th>
                  <th className="text-center px-4 py-3.5 font-semibold">Source</th>
                  <th className="text-right px-5 py-3.5 font-semibold">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {stocks.map((stock) => {
                  const pos = stock.changePercent >= 0;
                  return (
                    <tr
                      key={stock._id}
                      className="hover:bg-[var(--surface-elevated)]/45 transition-colors"
                    >
                      <td className="px-5 py-4">
                        <Link to={`${baseDetailPath}/${stock.symbol}`} className="group">
                          <p className="font-bold text-[var(--text)] group-hover:text-[#16C784] transition-colors">
                            {stock.symbol}
                          </p>
                          <p className="text-xs text-[var(--text-muted)] line-clamp-1">{stock.name}</p>
                        </Link>
                      </td>
                      <td className="px-4 py-4">
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-lg bg-[var(--surface-elevated)] text-[var(--text-muted)]">
                          {stock.exchange}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-xs text-[var(--text-muted)]">{stock.sector}</td>
                      <td className="px-4 py-4 text-right font-bold tabular-nums text-[var(--text)]">
                        {formatCurrency(stock.currentPrice, stock.currency)}
                      </td>
                      <td className="px-4 py-4 text-right tabular-nums">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-xs font-bold ${
                            pos ? 'bg-[#16C784]/12 text-[#16C784]' : 'bg-[#EA3943]/12 text-[#EA3943]'
                          }`}
                        >
                          {formatPercent(stock.changePercent)}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-right text-xs tabular-nums text-[var(--text-muted)]">
                        {formatCompact(stock.volume)}
                      </td>
                      <td className="px-4 py-4">
                        <MiniSparkline data={stock.sparkline} positive={pos} height={30} />
                      </td>
                      <td className="px-4 py-4 text-center">
                        <div className="flex flex-col items-center gap-0.5">
                          <DataSourceBadge source={stock.dataSource} />
                          <span className="text-[10px] text-[var(--text-muted)]">
                            {formatRelativeTime(stock.lastPriceUpdatedAt)}
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-right">
                        <Link
                          to={`${baseDetailPath}/${stock.symbol}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] hover:border-[#16C784] hover:text-[#16C784] transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" /> View
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="px-5 py-3 border-t border-[var(--border)] text-xs text-[var(--text-muted)] flex items-center justify-between">
            <span>Showing {stocks.length} listed equity record(s)</span>
            <span>Read-only market information</span>
          </div>
        </div>
      )}
    </div>
  );
}
