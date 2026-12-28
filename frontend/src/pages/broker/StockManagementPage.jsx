import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Search, Check, X } from 'lucide-react';
import { apiRequest } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import Modal from '../../components/common/Modal.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import DataSourceBadge from '../../components/common/DataSourceBadge.jsx';
import { LoadingSpinner, ErrorBanner, EmptyState } from '../../components/common/StateFeedback.jsx';
import { formatCompact, formatCurrency, formatSignedCurrency, formatPercent } from '../../utils/formatters.js';
import { notifyStockDataChanged, useLiveSync } from '../../utils/liveSync.js';

const EMPTY_FORM = {
  companyId: '',
  symbol: '',
  name: '',
  exchange: 'NSE',
  sector: '',
  currency: 'INR',
  listingStatus: 'active',
  currentPrice: '',
  previousClose: '',
  volume: '',
  marketCap: '',
  peRatio: '',
  dividendYield: '',
  dataSource: 'manual',
  isFeatured: false,
};

export default function StockManagementPage() {
  const toast = useToast();
  const [stocks, setStocks] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [search, setSearch] = useState('');
  const [exchange, setExchange] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [inlineEditId, setInlineEditId] = useState(null);
  const [inlinePrice, setInlinePrice] = useState('');
  const [inlineSaving, setInlineSaving] = useState(false);

  const load = async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const qs = new URLSearchParams({ limit: '150' });
      if (search.trim()) qs.set('search', search.trim());
      if (exchange !== 'all') qs.set('exchange', exchange);
      const [st, co] = await Promise.all([
        apiRequest(`/stocks?${qs.toString()}`),
        apiRequest('/companies?limit=200'),
      ]);
      setStocks(st.data || []);
      setCompanies(co.data || []);
    } catch (err) {
      if (!silent) setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(() => load(), 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, exchange]);

  useLiveSync(() => load({ silent: true }), {
    intervalMs: 5000,
    enabled: !modalOpen && !inlineEditId && !deleteTarget,
  });

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (stock) => {
    setEditing(stock);
    setForm({
      companyId: stock.companyId?._id || stock.companyId || '',
      symbol: stock.symbol,
      name: stock.name,
      exchange: stock.exchange,
      sector: stock.sector || '',
      currency: stock.currency || 'INR',
      listingStatus: stock.listingStatus || 'active',
      currentPrice: stock.currentPrice ?? '',
      previousClose: stock.previousClose ?? '',
      volume: stock.volume ?? '',
      marketCap: stock.marketCap ?? '',
      peRatio: stock.peRatio ?? '',
      dividendYield: stock.dividendYield ?? '',
      dataSource: stock.dataSource || 'manual',
      isFeatured: Boolean(stock.isFeatured),
    });
    setModalOpen(true);
  };

  const handleCompanyPick = (companyId) => {
    const co = companies.find((c) => c._id === companyId);
    setForm((prev) => ({
      ...prev,
      companyId,
      symbol: editing ? prev.symbol : co?.symbol || prev.symbol,
      name: editing ? prev.name : co?.name || prev.name,
      exchange: co?.exchange || prev.exchange,
      sector: co?.sector || prev.sector,
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        currentPrice: Number(form.currentPrice || 0),
        previousClose: Number(form.previousClose || form.currentPrice || 0),
        volume: Number(form.volume || 0),
        marketCap: Number(form.marketCap || 0),
        peRatio: form.peRatio === '' ? null : Number(form.peRatio),
        dividendYield: form.dividendYield === '' ? null : Number(form.dividendYield),
      };
      if (editing) {
        const res = await apiRequest(`/stocks/${editing._id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        if (res.data) {
          setStocks((prev) => prev.map((s) => (s._id === editing._id ? { ...s, ...res.data } : s)));
        }
        notifyStockDataChanged({ stockId: editing._id, symbol: res.data?.symbol || form.symbol, price: payload.currentPrice });
        toast.success(res.message);
      } else {
        const res = await apiRequest('/stocks', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notifyStockDataChanged({ stockId: res.data?._id, symbol: res.data?.symbol || form.symbol });
        toast.success(res.message);
      }
      setModalOpen(false);
      load({ silent: true });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const startInlinePriceEdit = (stock) => {
    setInlineEditId(stock._id);
    setInlinePrice(String(stock.currentPrice ?? ''));
  };

  const cancelInlinePriceEdit = () => {
    setInlineEditId(null);
    setInlinePrice('');
  };

  const saveInlinePrice = async (stock) => {
    const nextPrice = Number(inlinePrice);
    if (!Number.isFinite(nextPrice) || nextPrice < 0) {
      toast.error('Please enter a valid non-negative price.');
      return;
    }
    setInlineSaving(true);
    try {
      const res = await apiRequest(`/stocks/${stock._id}`, {
        method: 'PUT',
        body: JSON.stringify({ currentPrice: Number(nextPrice.toFixed(2)) }),
      });
      if (res.data) {
        setStocks((prev) => prev.map((s) => (s._id === stock._id ? { ...s, ...res.data } : s)));
      }
      notifyStockDataChanged({ stockId: stock._id, symbol: stock.symbol, price: Number(nextPrice.toFixed(2)) });
      toast.success(res.message);
      cancelInlinePriceEdit();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setInlineSaving(false);
    }
  };

  const previewCurrent = Number(form.currentPrice);
  const previewPrev = Number(form.previousClose || form.currentPrice);
  const hasPricePreview = Number.isFinite(previewCurrent) && form.currentPrice !== '' && Number.isFinite(previewPrev) && previewPrev > 0;
  const previewChange = hasPricePreview ? Number((previewCurrent - previewPrev).toFixed(2)) : 0;
  const previewChangePct = hasPricePreview ? Number(((previewChange / previewPrev) * 100).toFixed(2)) : 0;

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await apiRequest(`/stocks/${deleteTarget._id}`, { method: 'DELETE' });
      notifyStockDataChanged({ stockId: deleteTarget._id, symbol: deleteTarget.symbol, deleted: true });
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
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text)]">Stock Management</h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Add, edit, feature, or remove listed stocks. Every action is logged automatically.
          </p>
        </div>
        <button onClick={openCreate} className="arthx-btn-primary">
          <Plus className="w-4 h-4" /> Add Stock
        </button>
      </div>

      <div className="arthx-card p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search symbol, name, or sector..."
            className="arthx-input pl-10"
          />
        </div>
        <select value={exchange} onChange={(e) => setExchange(e.target.value)} className="arthx-input sm:w-48">
          <option value="all">All Exchanges</option>
          <option value="NSE">NSE</option>
          <option value="BSE">BSE</option>
          <option value="NASDAQ">NASDAQ</option>
        </select>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingSpinner />
      ) : stocks.length === 0 ? (
        <EmptyState title="No stocks found" description="Add your first stock listing using the button above." />
      ) : (
        <div className="arthx-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-elevated)]/60 text-xs uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="text-left px-5 py-3.5">Stock</th>
                  <th className="text-left px-4 py-3.5">Exchange / Sector</th>
                  <th className="text-right px-4 py-3.5">Price</th>
                  <th className="text-right px-4 py-3.5">Change</th>
                  <th className="text-right px-4 py-3.5">Volume</th>
                  <th className="text-center px-4 py-3.5">Status</th>
                  <th className="text-center px-4 py-3.5">Source</th>
                  <th className="text-right px-5 py-3.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {stocks.map((s) => (
                  <tr key={s._id} className="hover:bg-[var(--surface-elevated)]/45">
                    <td className="px-5 py-3.5">
                      <p className="font-bold">
                        {s.symbol}{' '}
                        {s.isFeatured && (
                          <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded bg-amber-400/15 text-amber-400">
                            Featured
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-[var(--text-muted)] line-clamp-1">{s.name}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <span className="font-semibold">{s.exchange}</span>
                      <p className="text-[var(--text-muted)]">{s.sector}</p>
                    </td>
                    <td className="px-4 py-3.5 text-right font-bold tabular-nums whitespace-nowrap">
                      {inlineEditId === s._id ? (
                        <div className="inline-flex items-center gap-1 justify-end">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            autoFocus
                            value={inlinePrice}
                            onChange={(e) => setInlinePrice(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                saveInlinePrice(s);
                              } else if (e.key === 'Escape') {
                                cancelInlinePriceEdit();
                              }
                            }}
                            className="arthx-input w-24 py-1 px-2 text-right text-xs font-bold tabular-nums"
                          />
                          <button
                            type="button"
                            disabled={inlineSaving}
                            onClick={() => saveInlinePrice(s)}
                            className="p-1 rounded-lg bg-[#16C784]/15 text-[#16C784] hover:bg-[#16C784]/25"
                            title="Save price"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={inlineSaving}
                            onClick={cancelInlinePriceEdit}
                            className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[#EA3943] hover:bg-[#EA3943]/10"
                            title="Cancel"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startInlinePriceEdit(s)}
                          className="group inline-flex items-center gap-1.5 hover:text-[#16C784] transition-colors"
                          title="Click to edit live price immediately"
                        >
                          <span>{formatCurrency(s.currentPrice, s.currency)}</span>
                          <Pencil className="w-3 h-3 opacity-0 group-hover:opacity-75 transition-opacity" />
                        </button>
                      )}
                    </td>
                    <td className={`px-4 py-3.5 text-right font-semibold tabular-nums whitespace-nowrap ${s.changePercent >= 0 ? 'text-[#16C784]' : 'text-[#EA3943]'}`}>
                      <div>{formatPercent(s.changePercent)}</div>
                      <div className="text-[10px] font-medium opacity-80">{formatSignedCurrency(s.change || 0, s.currency)}</div>
                    </td>
                    <td className="px-4 py-3.5 text-right text-xs tabular-nums text-[var(--text-muted)]">{formatCompact(s.volume)}</td>
                    <td className="px-4 py-3.5 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${s.listingStatus === 'active' ? 'bg-[#16C784]/12 text-[#16C784]' : 'bg-amber-400/15 text-amber-400'}`}>
                        {s.listingStatus}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-center"><DataSourceBadge source={s.dataSource} /></td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <button onClick={() => openEdit(s)} className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[#16C784] hover:bg-[#16C784]/10" title="Edit stock">
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button onClick={() => setDeleteTarget(s)} className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[#EA3943] hover:bg-[#EA3943]/10" title="Delete stock">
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

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Stock · ${editing.symbol}` : 'Add New Stock Listing'}
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="arthx-label">Company</label>
              <select
                required
                value={form.companyId}
                onChange={(e) => handleCompanyPick(e.target.value)}
                className="arthx-input"
              >
                <option value="">Select a company...</option>
                {companies.map((c) => (
                  <option key={c._id} value={c._id}>{c.name} ({c.symbol})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="arthx-label">Symbol</label>
              <input required value={form.symbol} onChange={(e) => setForm({ ...form, symbol: e.target.value.toUpperCase() })} className="arthx-input" />
            </div>
            <div>
              <label className="arthx-label">Display Name</label>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="arthx-input" />
            </div>
            <div>
              <label className="arthx-label">Exchange</label>
              <input required value={form.exchange} onChange={(e) => setForm({ ...form, exchange: e.target.value.toUpperCase() })} className="arthx-input" />
            </div>
            <div>
              <label className="arthx-label">Sector</label>
              <input required value={form.sector} onChange={(e) => setForm({ ...form, sector: e.target.value })} className="arthx-input" />
            </div>
            <div>
              <label className="arthx-label">Current Price</label>
              <input type="number" step="0.01" required value={form.currentPrice} onChange={(e) => setForm({ ...form, currentPrice: e.target.value })} className="arthx-input" />
            </div>
            <div>
              <label className="arthx-label">Previous Close</label>
              <input type="number" step="0.01" value={form.previousClose} onChange={(e) => setForm({ ...form, previousClose: e.target.value })} className="arthx-input" />
            </div>
            {hasPricePreview && (
              <div className="sm:col-span-2 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)]/60 px-4 py-2.5 flex items-center justify-between text-xs tabular-nums">
                <span className="text-[var(--text-muted)] font-semibold">Live Price Gain / Loss Preview</span>
                <span className={`font-bold ${previewChange >= 0 ? 'text-[#16C784]' : 'text-[#EA3943]'}`}>
                  {formatSignedCurrency(previewChange, form.currency)} ({formatPercent(previewChangePct)})
                </span>
              </div>
            )}
            <div>
              <label className="arthx-label">Volume</label>
              <input type="number" value={form.volume} onChange={(e) => setForm({ ...form, volume: e.target.value })} className="arthx-input" />
            </div>
            <div>
              <label className="arthx-label">Currency</label>
              <select value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} className="arthx-input">
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
              </select>
            </div>
            <div>
              <label className="arthx-label">Listing Status</label>
              <select value={form.listingStatus} onChange={(e) => setForm({ ...form, listingStatus: e.target.value })} className="arthx-input">
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
                <option value="delisted">Delisted</option>
              </select>
            </div>
            <div>
              <label className="arthx-label">Data Source Label</label>
              <select value={form.dataSource} onChange={(e) => setForm({ ...form, dataSource: e.target.value })} className="arthx-input">
                <option value="manual">Manual (Broker Entered)</option>
                <option value="simulated">Simulated</option>
                <option value="historical">Historical</option>
                <option value="delayed">Delayed</option>
                <option value="live">Live Feed</option>
              </select>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-sm text-[var(--text)] cursor-pointer">
            <input
              type="checkbox"
              checked={form.isFeatured}
              onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
              className="accent-[#16C784] w-4 h-4"
            />
            Feature on public landing page
          </label>

          <div className="flex justify-end gap-3 pt-4 border-t border-[var(--border)]">
            <button type="button" onClick={() => setModalOpen(false)} className="arthx-btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="arthx-btn-primary">
              {saving ? 'Saving...' : editing ? 'Update Stock' : 'Create Stock'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Stock Listing"
        message={`Delete ${deleteTarget?.symbol} (${deleteTarget?.name}) and all its price & historical records? This action cannot be undone.`}
      />
    </div>
  );
}
