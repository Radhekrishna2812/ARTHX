import { useEffect, useState } from 'react';
import { Plus, Trash2, DollarSign } from 'lucide-react';
import { apiRequest } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import DataSourceBadge from '../../components/common/DataSourceBadge.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import { LoadingSpinner, ErrorBanner } from '../../components/common/StateFeedback.jsx';
import { formatCompact, formatCurrency, formatDateTime, formatPercent } from '../../utils/formatters.js';
import { notifyStockDataChanged, useLiveSync } from '../../utils/liveSync.js';

export default function PriceManagementPage() {
  const toast = useToast();
  const [stocks, setStocks] = useState([]);
  const [prices, setPrices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const [form, setForm] = useState({
    stockId: '',
    price: '',
    previousClose: '',
    volume: '',
    open: '',
    high: '',
    low: '',
    dataSource: 'manual',
    notes: '',
  });

  const load = async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const [st, pr] = await Promise.all([
        apiRequest('/stocks?limit=150'),
        apiRequest('/prices?limit=50'),
      ]);
      setStocks(st.data || []);
      setPrices(pr.data || []);
    } catch (err) {
      if (!silent) setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  useLiveSync(() => load({ silent: true }), { intervalMs: 5000, enabled: !saving && !deleteTarget });

  const handleStockPick = (stockId) => {
    const s = stocks.find((x) => x._id === stockId);
    setForm((prev) => ({
      ...prev,
      stockId,
      previousClose: s?.currentPrice ?? '',
      price: s?.currentPrice ?? '',
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest('/prices', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          price: Number(form.price),
          previousClose: form.previousClose === '' ? undefined : Number(form.previousClose),
          volume: Number(form.volume || 0),
          open: form.open === '' ? Number(form.price) : Number(form.open),
          high: form.high === '' ? Number(form.price) : Number(form.high),
          low: form.low === '' ? Number(form.price) : Number(form.low),
        }),
      });
      notifyStockDataChanged({ stockId: form.stockId, price: Number(form.price) });
      toast.success(res.message);
      setForm({ stockId: '', price: '', previousClose: '', volume: '', open: '', high: '', low: '', dataSource: 'manual', notes: '' });
      load({ silent: true });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await apiRequest(`/prices/${deleteTarget._id}`, { method: 'DELETE' });
      notifyStockDataChanged({ stockId: deleteTarget.stockId?._id || deleteTarget.stockId, deleted: true });
      toast.success(res.message);
      load({ silent: true });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeleteTarget(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold">Price Management</h1>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Record updated stock prices and automatically synchronize historical OHLC chart data.
        </p>
      </div>

      {/* Add Price Form */}
      <form onSubmit={handleSubmit} className="arthx-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <DollarSign className="w-5 h-5 text-[#16C784]" />
          <h2 className="font-display font-bold text-lg">Add / Update Stock Price</h2>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="sm:col-span-2">
            <label className="arthx-label">Stock</label>
            <select required value={form.stockId} onChange={(e) => handleStockPick(e.target.value)} className="arthx-input">
              <option value="">Select stock...</option>
              {stocks.map((s) => (
                <option key={s._id} value={s._id}>{s.symbol} — {s.name} ({formatCurrency(s.currentPrice, s.currency)})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="arthx-label">New Price</label>
            <input type="number" step="0.01" required value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} className="arthx-input" />
          </div>
          <div>
            <label className="arthx-label">Previous Close</label>
            <input type="number" step="0.01" value={form.previousClose} onChange={(e) => setForm({ ...form, previousClose: e.target.value })} className="arthx-input" />
          </div>
          <div>
            <label className="arthx-label">Open</label>
            <input type="number" step="0.01" value={form.open} onChange={(e) => setForm({ ...form, open: e.target.value })} className="arthx-input" />
          </div>
          <div>
            <label className="arthx-label">High</label>
            <input type="number" step="0.01" value={form.high} onChange={(e) => setForm({ ...form, high: e.target.value })} className="arthx-input" />
          </div>
          <div>
            <label className="arthx-label">Low</label>
            <input type="number" step="0.01" value={form.low} onChange={(e) => setForm({ ...form, low: e.target.value })} className="arthx-input" />
          </div>
          <div>
            <label className="arthx-label">Volume</label>
            <input type="number" value={form.volume} onChange={(e) => setForm({ ...form, volume: e.target.value })} className="arthx-input" />
          </div>
          <div>
            <label className="arthx-label">Data Source</label>
            <select value={form.dataSource} onChange={(e) => setForm({ ...form, dataSource: e.target.value })} className="arthx-input">
              <option value="manual">Manual</option>
              <option value="historical">Historical</option>
              <option value="simulated">Simulated</option>
              <option value="delayed">Delayed</option>
              <option value="live">Live</option>
            </select>
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <label className="arthx-label">Notes</label>
            <input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Reason or verification note..." className="arthx-input" />
          </div>
        </div>
        <button type="submit" disabled={saving} className="arthx-btn-primary">
          <Plus className="w-4 h-4" />
          {saving ? 'Recording...' : 'Record Price Entry'}
        </button>
      </form>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingSpinner />
      ) : (
        <div className="arthx-card overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--border)]">
            <h3 className="font-display font-bold text-base">Recent Price Records</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-elevated)]/60 text-xs uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="text-left px-5 py-3">Symbol</th>
                  <th className="text-right px-4 py-3">Price</th>
                  <th className="text-right px-4 py-3">Change %</th>
                  <th className="text-right px-4 py-3">Volume</th>
                  <th className="text-center px-4 py-3">Source</th>
                  <th className="text-left px-4 py-3">Recorded At</th>
                  <th className="text-right px-5 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)] tabular-nums">
                {prices.map((p) => (
                  <tr key={p._id} className="hover:bg-[var(--surface-elevated)]/45">
                    <td className="px-5 py-3 font-bold">{p.symbol}</td>
                    <td className="px-4 py-3 text-right font-bold">{formatCurrency(p.price, p.stockId?.currency || 'INR')}</td>
                    <td className={`px-4 py-3 text-right font-semibold ${p.changePercent >= 0 ? 'text-[#16C784]' : 'text-[#EA3943]'}`}>
                      {formatPercent(p.changePercent)}
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-[var(--text-muted)]">{formatCompact(p.volume)}</td>
                    <td className="px-4 py-3 text-center"><DataSourceBadge source={p.dataSource} /></td>
                    <td className="px-4 py-3 text-xs text-[var(--text-muted)]">{formatDateTime(p.recordedAt)}</td>
                    <td className="px-5 py-3 text-right">
                      <button onClick={() => setDeleteTarget(p)} className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[#EA3943] hover:bg-[#EA3943]/10">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Price Record"
        message={`Delete historical price entry of ${deleteTarget?.price} for ${deleteTarget?.symbol}?`}
      />
    </div>
  );
}
