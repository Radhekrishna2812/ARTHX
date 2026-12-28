import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import DataSourceBadge from '../../components/common/DataSourceBadge.jsx';
import MiniSparkline from '../../components/charts/MiniSparkline.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import { LoadingSpinner, ErrorBanner, EmptyState } from '../../components/common/StateFeedback.jsx';
import { formatCurrency, formatPercent } from '../../utils/formatters.js';
import { useLiveSync } from '../../utils/liveSync.js';

export default function WatchlistPage() {
  const toast = useToast();
  const [watchlist, setWatchlist] = useState({ name: 'My Watchlist', stockIds: [] });
  const [allStocks, setAllStocks] = useState([]);
  const [selectedStockId, setSelectedStockId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [removeTarget, setRemoveTarget] = useState(null);

  const load = async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const [wl, st] = await Promise.all([
        apiRequest('/watchlists'),
        apiRequest('/stocks?limit=100'),
      ]);
      setWatchlist(wl.data || { name: 'My Watchlist', stockIds: [] });
      setAllStocks(st.data || []);
    } catch (err) {
      if (!silent) setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  useLiveSync(() => load({ silent: true }), { intervalMs: 5000, enabled: !removeTarget });

  const savedIds = new Set((watchlist.stockIds || []).map((s) => s._id));
  const availableToAdd = allStocks.filter((s) => !savedIds.has(s._id));

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!selectedStockId) return;
    try {
      const res = await apiRequest('/watchlists/items', {
        method: 'POST',
        body: JSON.stringify({ stockId: selectedStockId }),
      });
      setWatchlist(res.data);
      setSelectedStockId('');
      toast.success(res.message);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleRemove = async () => {
    if (!removeTarget) return;
    try {
      const res = await apiRequest(`/watchlists/items/${removeTarget._id}`, { method: 'DELETE' });
      setWatchlist(res.data);
      toast.info(`${removeTarget.symbol} removed from watchlist.`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRemoveTarget(null);
    }
  };

  if (loading) return <LoadingSpinner />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text)]">
            {watchlist.name || 'Personal Watchlist'}
          </h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Save stocks you want to monitor closely. Changes only affect your personal list.
          </p>
        </div>

        <form onSubmit={handleAdd} className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={selectedStockId}
            onChange={(e) => setSelectedStockId(e.target.value)}
            className="arthx-input sm:w-64"
          >
            <option value="">Select stock to track...</option>
            {availableToAdd.map((s) => (
              <option key={s._id} value={s._id}>{s.symbol} — {s.name}</option>
            ))}
          </select>
          <button type="submit" disabled={!selectedStockId} className="arthx-btn-primary shrink-0">
            <Plus className="w-4 h-4" /> Add
          </button>
        </form>
      </div>

      {(watchlist.stockIds || []).length === 0 ? (
        <EmptyState
          icon={Bookmark}
          title="Your watchlist is empty"
          description="Select a stock from the dropdown above or open any stock details page to save it here."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {(watchlist.stockIds || []).map((s) => {
            const up = s.changePercent >= 0;
            return (
              <div key={s._id} className="arthx-card arthx-card-hover p-5 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link to={`/user/stocks/${s.symbol}`} className="font-display font-bold text-lg hover:text-[#16C784]">
                      {s.symbol}
                    </Link>
                    <p className="text-xs text-[var(--text-muted)] line-clamp-1">{s.name}</p>
                  </div>
                  <button
                    onClick={() => setRemoveTarget(s)}
                    className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[#EA3943] hover:bg-[#EA3943]/10 transition-colors"
                    title="Remove from watchlist"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-end justify-between gap-3">
                  <div className="tabular-nums">
                    <p className="text-2xl font-extrabold">{formatCurrency(s.currentPrice, s.currency)}</p>
                    <p className={`text-xs font-bold ${up ? 'text-[#16C784]' : 'text-[#EA3943]'}`}>
                      {formatPercent(s.changePercent)}
                    </p>
                  </div>
                  <div className="w-24">
                    <MiniSparkline data={s.sparkline} positive={up} height={36} />
                  </div>
                </div>

                <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between">
                  <DataSourceBadge source={s.dataSource} />
                  <Link to={`/user/stocks/${s.symbol}`} className="text-xs font-semibold text-[#16C784] hover:underline">
                    View chart →
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        onConfirm={handleRemove}
        title="Remove from Watchlist"
        message={`Remove ${removeTarget?.symbol} from your personal watchlist?`}
        confirmLabel="Remove"
      />
    </div>
  );
}
