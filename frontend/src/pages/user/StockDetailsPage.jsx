import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Building2,
  Clock,
  Globe,
  TrendingUp,
  TrendingDown,
} from 'lucide-react';
import { apiRequest } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import MarketAreaChart from '../../components/charts/MarketAreaChart.jsx';
import DataSourceBadge from '../../components/common/DataSourceBadge.jsx';
import { LoadingSpinner, ErrorBanner } from '../../components/common/StateFeedback.jsx';
import {
  formatChange,
  formatCompact,
  formatCurrency,
  formatDateTime,
  formatPercent,
} from '../../utils/formatters.js';
import { useLiveSync } from '../../utils/liveSync.js';

export default function StockDetailsPage({ backPath = '/stocks' }) {
  const { symbol } = useParams();
  const { isUser } = useAuth();
  const toast = useToast();

  const [stock, setStock] = useState(null);
  const [history, setHistory] = useState([]);
  const [recentPrices, setRecentPrices] = useState([]);
  const [range, setRange] = useState('3M');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [inWatchlist, setInWatchlist] = useState(false);
  const [wlLoading, setWlLoading] = useState(false);

  const loadDetails = async (selectedRange = range, { silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const res = await apiRequest(`/stocks/${encodeURIComponent(symbol)}?range=${selectedRange}`);
      setStock(res.data.stock);
      setHistory(res.data.history || []);
      setRecentPrices(res.data.recentPrices || []);

      if (isUser) {
        const wl = await apiRequest('/watchlists').catch(() => null);
        const ids = (wl?.data?.stockIds || []).map((s) => (typeof s === 'string' ? s : s._id));
        setInWatchlist(ids.includes(res.data.stock._id));
      }
    } catch (err) {
      if (!silent) setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadDetails('3M');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, isUser]);

  useLiveSync(() => loadDetails(range, { silent: true }), { intervalMs: 5000 });

  const handleRangeChange = async (r) => {
    setRange(r);
    try {
      const res = await apiRequest(`/stocks/${encodeURIComponent(symbol)}?range=${r}`);
      setHistory(res.data.history || []);
    } catch {
      // keep existing chart
    }
  };

  const toggleWatchlist = async () => {
    if (!stock || !isUser) return;
    setWlLoading(true);
    try {
      if (inWatchlist) {
        await apiRequest(`/watchlists/items/${stock._id}`, { method: 'DELETE' });
        setInWatchlist(false);
        toast.info(`${stock.symbol} removed from your watchlist.`);
      } else {
        await apiRequest('/watchlists/items', {
          method: 'POST',
          body: JSON.stringify({ stockId: stock._id }),
        });
        setInWatchlist(true);
        toast.success(`${stock.symbol} saved to your watchlist.`);
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setWlLoading(false);
    }
  };

  if (loading) return <div className={backPath === '/stocks' ? 'max-w-7xl mx-auto px-4 py-12' : ''}><LoadingSpinner /></div>;
  if (error || !stock) return <div className={backPath === '/stocks' ? 'max-w-7xl mx-auto px-4 py-12' : ''}><ErrorBanner message={error || 'Stock not found.'} onRetry={() => loadDetails()} /></div>;

  const pos = stock.changePercent >= 0;
  const company = stock.companyId || {};
  const currencyPrefix = stock.currency === 'USD' ? '$' : '₹';

  return (
    <div className={backPath === '/stocks' ? 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6' : 'space-y-6'}>
      <Link to={backPath} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[#16C784] transition-colors">
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Stock Listings
      </Link>

      {/* Header card */}
      <div className="arthx-card p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold px-2.5 py-0.5 rounded-lg bg-[var(--surface-elevated)] text-[var(--text-muted)]">
              {stock.exchange}
            </span>
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-lg bg-[var(--surface-elevated)] text-[var(--text-muted)]">
              {stock.sector}
            </span>
            <DataSourceBadge source={stock.dataSource} size="sm" />
            <span className="text-[11px] uppercase font-bold text-[#16C784]">{stock.listingStatus}</span>
          </div>
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-[var(--text)]">
            {stock.symbol}{' '}
            <span className="text-lg sm:text-2xl font-semibold text-[var(--text-muted)]">{stock.name}</span>
          </h1>
          <div className="flex flex-wrap items-baseline gap-3 tabular-nums pt-1">
            <span className="text-3xl sm:text-4xl font-display font-extrabold text-[var(--text)]">
              {formatCurrency(stock.currentPrice, stock.currency)}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-bold ${
                pos ? 'bg-[#16C784]/15 text-[#16C784]' : 'bg-[#EA3943]/15 text-[#EA3943]'
              }`}
            >
              {pos ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
              {formatChange(stock.change)} ({formatPercent(stock.changePercent)})
            </span>
          </div>
          <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            Last price update: {formatDateTime(stock.lastPriceUpdatedAt)}
          </p>
        </div>

        {isUser && (
          <button
            onClick={toggleWatchlist}
            disabled={wlLoading}
            className={inWatchlist ? 'arthx-btn-secondary border-[#16C784]/50 text-[#16C784]' : 'arthx-btn-primary'}
          >
            {inWatchlist ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
            {inWatchlist ? 'Saved in Watchlist' : 'Add to Watchlist'}
          </button>
        )}
      </div>

      {/* Interactive Chart */}
      <div className="arthx-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-lg text-[var(--text)]">Historical Price &amp; Volume</h2>
            <p className="text-xs text-[var(--text-muted)]">Source labeled as {stock.dataSource?.toUpperCase()}</p>
          </div>
          <div className="flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-1">
            {['1W', '1M', '3M', '6M', '1Y', 'ALL'].map((r) => (
              <button
                key={r}
                onClick={() => handleRangeChange(r)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  range === r ? 'bg-[#16C784] text-[#062116]' : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
        <MarketAreaChart
          data={history}
          height={330}
          positive={pos}
          currencyPrefix={currencyPrefix}
          showVolume
        />
      </div>

      {/* Metrics grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Previous Close', value: formatCurrency(stock.previousClose, stock.currency) },
          { label: 'Open Price', value: formatCurrency(stock.openPrice, stock.currency) },
          { label: 'Day High', value: formatCurrency(stock.dayHigh, stock.currency) },
          { label: 'Day Low', value: formatCurrency(stock.dayLow, stock.currency) },
          { label: '52W High', value: formatCurrency(stock.week52High, stock.currency) },
          { label: '52W Low', value: formatCurrency(stock.week52Low, stock.currency) },
          { label: 'Trading Volume', value: formatCompact(stock.volume) },
          { label: 'Market Cap', value: stock.marketCap ? formatCompact(stock.marketCap, currencyPrefix) : '—' },
          { label: 'P/E Ratio', value: stock.peRatio ? stock.peRatio.toFixed(2) : '—' },
          { label: 'Dividend Yield', value: stock.dividendYield ? `${stock.dividendYield.toFixed(2)}%` : '—' },
          { label: 'Currency', value: stock.currency },
          { label: 'ISIN', value: company.isin || '—' },
        ].map((metric) => (
          <div key={metric.label} className="arthx-card p-4">
            <p className="text-[11px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">{metric.label}</p>
            <p className="mt-1.5 text-base font-bold text-[var(--text)] tabular-nums">{metric.value}</p>
          </div>
        ))}
      </div>

      {/* Company Info + Recent Price Records */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 arthx-card p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <Building2 className="w-5 h-5 text-[#16C784]" />
            <h3 className="font-display font-bold text-lg">Company Information</h3>
          </div>
          <p className="text-sm text-[var(--text-muted)] leading-relaxed">
            {company.description || 'No corporate profile description has been added yet.'}
          </p>
          <div className="grid sm:grid-cols-2 gap-3 text-sm pt-2">
            <p><span className="text-[var(--text-muted)]">CEO:</span> <strong>{company.ceo || '—'}</strong></p>
            <p><span className="text-[var(--text-muted)]">Headquarters:</span> <strong>{company.headquarters || '—'}</strong></p>
            <p><span className="text-[var(--text-muted)]">Founded:</span> <strong>{company.foundedYear || '—'}</strong></p>
            <p><span className="text-[var(--text-muted)]">Employees:</span> <strong>{company.employees ? company.employees.toLocaleString('en-IN') : '—'}</strong></p>
          </div>
          {company.website && (
            <a href={company.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16C784] hover:underline pt-2">
              <Globe className="w-3.5 h-3.5" /> Visit Corporate Website
            </a>
          )}
        </div>

        <div className="lg:col-span-5 arthx-card p-6 space-y-4">
          <h3 className="font-display font-bold text-lg">Recent Price Log</h3>
          <div className="divide-y divide-[var(--border)] max-h-72 overflow-y-auto">
            {recentPrices.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">No recent entries recorded.</p>
            ) : (
              recentPrices.map((p) => (
                <div key={p._id} className="py-3 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-bold tabular-nums text-[var(--text)]">
                      {formatCurrency(p.price, stock.currency)}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">{formatDateTime(p.recordedAt)}</p>
                  </div>
                  <DataSourceBadge source={p.dataSource} />
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
