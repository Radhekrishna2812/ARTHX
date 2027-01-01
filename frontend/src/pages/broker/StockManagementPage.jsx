import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Search, Check, X, Activity, Square } from 'lucide-react';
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

const EMPTY_FLUCTUATION = {
  enabled: false,
  targetPrice: '',
  durationSeconds: 60,
  stepSeconds: 5,
  holdTarget: true,
};

const TARGET_PRESETS = [-1, -2, -5, -10, -20, 2, 5, 10];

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
  const [fluctuation, setFluctuation] = useState(EMPTY_FLUCTUATION);
  const [clearingPlan, setClearingPlan] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [inlineEditId, setInlineEditId] = useState(null);
  const [inlinePrice, setInlinePrice] = useState('');
  const [inlineSaving, setInlineSaving] = useState(false);
  const [resumingId, setResumingId] = useState(null);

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
    setFluctuation(EMPTY_FLUCTUATION);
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
    const plan = stock.fluctuationPlan;
    setFluctuation(
      plan?.enabled
        ? {
            enabled: true,
            targetPrice: plan.targetPrice ?? '',
            durationSeconds: plan.durationSeconds ?? 60,
            stepSeconds: plan.stepSeconds ?? 5,
            holdTarget: plan.holdTarget !== false,
          }
        : {
            enabled: false,
            targetPrice: '',
            durationSeconds: 60,
            stepSeconds: 5,
            holdTarget: true,
          }
    );
    setModalOpen(true);
  };

  const applyTargetPreset = (pct) => {
    const base = Number(form.currentPrice || editing?.currentPrice || 0);
    if (!Number.isFinite(base) || base <= 0) return;
    const next = Math.max(0.01, Number((base * (1 + pct / 100)).toFixed(2)));
    setFluctuation((prev) => ({ ...prev, enabled: true, targetPrice: String(next) }));
  };

  const handleClearPlan = async () => {
    if (!editing) return;
    setClearingPlan(true);
    try {
      const res = await apiRequest(`/stocks/${editing._id}/fluctuation`, { method: 'DELETE' });
      setFluctuation(EMPTY_FLUCTUATION);
      setEditing((prev) =>
        prev
          ? {
              ...prev,
              ...(res.data || {}),
              dataSource: res.data?.dataSource || 'live',
              fluctuationPlan: null,
            }
          : prev
      );
      if (res.data) {
        setForm((prev) => ({
          ...prev,
          currentPrice: res.data.currentPrice ?? prev.currentPrice,
          previousClose: res.data.previousClose ?? prev.previousClose,
          dataSource: res.data.dataSource || 'live',
        }));
      }
      setStocks((prev) =>
        prev.map((s) =>
          s._id === editing._id
            ? {
                ...s,
                ...(res.data || {}),
                dataSource: res.data?.dataSource || 'live',
                fluctuationPlan: null,
              }
            : s
        )
      );
      notifyStockDataChanged({ stockId: editing._id, symbol: editing.symbol });
      toast.success(res.message);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setClearingPlan(false);
    }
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
        const existingPlan = editing.fluctuationPlan?.enabled ? editing.fluctuationPlan : null;
        let updatedPlan = res.data?.fluctuationPlan ?? null;
        let toastMsg = res.message;

        if (fluctuation.enabled) {
          const tPrice = Number(fluctuation.targetPrice);
          const durSec = Number(fluctuation.durationSeconds);
          const stepSec = Number(fluctuation.stepSeconds || 5);
          if (!Number.isFinite(tPrice) || tPrice <= 0) {
            toast.error('Please enter a valid target price for auto fluctuation.');
            setSaving(false);
            return;
          }
          if (!Number.isFinite(durSec) || durSec < 2 || durSec > 86400) {
            toast.error('Duration must be between 2 and 86400 seconds.');
            setSaving(false);
            return;
          }
          const planChanged =
            !existingPlan ||
            Number(existingPlan.targetPrice) !== tPrice ||
            Number(existingPlan.durationSeconds) !== durSec ||
            Number(existingPlan.stepSeconds) !== Math.max(1, Math.min(durSec, stepSec)) ||
            Boolean(existingPlan.holdTarget !== false) !== Boolean(fluctuation.holdTarget) ||
            (existingPlan.status === 'running' && Math.abs(Number(payload.currentPrice) - Number(editing.currentPrice)) > 0.001);

          // Avoid re-scheduling an unchanged completed/flat plan when saving other stock fields
          if (planChanged) {
            const planRes = await apiRequest(`/stocks/${editing._id}/fluctuation`, {
              method: 'PUT',
              body: JSON.stringify({
                startPrice: payload.currentPrice > 0 ? payload.currentPrice : Number(editing.currentPrice || 0),
                targetPrice: tPrice,
                durationSeconds: durSec,
                stepSeconds: Math.max(1, Math.min(durSec, stepSec)),
                holdTarget: Boolean(fluctuation.holdTarget),
              }),
            });
            updatedPlan = planRes.data || null;
            toastMsg = planRes.message;
          }
        } else if (existingPlan && updatedPlan) {
          await apiRequest(`/stocks/${editing._id}/fluctuation`, { method: 'DELETE' });
          updatedPlan = null;
        }

        toast.success(toastMsg);
        if (res.data) {
          setStocks((prev) =>
            prev.map((s) => (s._id === editing._id ? { ...s, ...res.data, fluctuationPlan: updatedPlan } : s))
          );
        }
        notifyStockDataChanged({ stockId: editing._id, symbol: res.data?.symbol || form.symbol, price: payload.currentPrice });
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
      const roundedPrice = Number(nextPrice.toFixed(2));
      const res = await apiRequest(`/stocks/${stock._id}`, {
        method: 'PUT',
        body: JSON.stringify({ currentPrice: roundedPrice, dataSource: 'manual' }),
      });
      if (res.data) {
        setStocks((prev) => prev.map((s) => (s._id === stock._id ? { ...s, ...res.data } : s)));
      }
      notifyStockDataChanged({ stockId: stock._id, symbol: stock.symbol, price: roundedPrice });
      toast.success(res.message);
      cancelInlinePriceEdit();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setInlineSaving(false);
    }
  };

  const handleResumeLive = async (stock) => {
    setResumingId(stock._id);
    try {
      const res = await apiRequest(`/stocks/${stock._id}`, {
        method: 'PUT',
        body: JSON.stringify({ dataSource: 'live' }),
      });
      if (res.data) {
        setStocks((prev) => prev.map((s) => (s._id === stock._id ? { ...s, ...res.data } : s)));
      }
      notifyStockDataChanged({ stockId: stock._id, symbol: stock.symbol });
      toast.success(res.message);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setResumingId(null);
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
                        {s.fluctuationPlan?.enabled && (
                          <span
                            className={`ml-1 text-[10px] px-1.5 py-0.5 rounded font-bold ${
                              s.fluctuationPlan.direction === 'down'
                                ? 'bg-[#EA3943]/15 text-[#EA3943]'
                                : 'bg-[#16C784]/15 text-[#16C784]'
                            }`}
                          >
                            {s.fluctuationPlan.status === 'completed'
                              ? 'HOLD'
                              : s.fluctuationPlan.direction === 'down'
                              ? 'AUTO ↓'
                              : 'AUTO ↑'}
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
                    <td className="px-4 py-3.5 text-center">
                      {s.dataSource === 'manual' || s.fluctuationPlan?.enabled ? (
                        <button
                          type="button"
                          disabled={resumingId === s._id}
                          onClick={() => handleResumeLive(s)}
                          className="inline-flex items-center justify-center rounded-full transition-opacity hover:opacity-80 disabled:opacity-50"
                          title="Price locked — click to resume Live feed"
                        >
                          <DataSourceBadge source={s.dataSource} />
                        </button>
                      ) : (
                        <DataSourceBadge source={s.dataSource} />
                      )}
                    </td>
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
              <input
                type="number"
                step="0.01"
                required
                value={form.currentPrice}
                onChange={(e) => {
                  const next = e.target.value;
                  setForm((prev) => ({
                    ...prev,
                    currentPrice: next,
                    dataSource: editing && prev.dataSource !== 'manual' ? 'manual' : prev.dataSource,
                  }));
                }}
                className="arthx-input"
              />
            </div>
            <div>
              <label className="arthx-label">Previous Close</label>
              <input
                type="number"
                step="0.01"
                value={form.previousClose}
                onChange={(e) => {
                  const next = e.target.value;
                  setForm((prev) => ({
                    ...prev,
                    previousClose: next,
                    dataSource: editing && prev.dataSource !== 'manual' ? 'manual' : prev.dataSource,
                  }));
                }}
                className="arthx-input"
              />
            </div>
            {editing && form.dataSource === 'manual' && (
              <div className="sm:col-span-2 rounded-xl border border-slate-500/30 bg-slate-500/10 px-4 py-2 text-[11px] text-[var(--text-muted)]">
                Locked as <strong className="text-[var(--text)]">MANUAL</strong> so live feed sync and auto-ticks won’t overwrite your price. Switch Data Source to <strong className="text-[#16C784]">Live Feed</strong> (or click the MANUAL badge in the table) to resume live market prices.
              </div>
            )}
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

          {/* Per-Stock Timed Auto Fluctuation Control */}
          {editing && (() => {
            const startVal = Number(form.currentPrice || editing.currentPrice || 0);
            const targetVal = Number(fluctuation.targetPrice);
            const durVal = Math.max(2, Number(fluctuation.durationSeconds) || 0);
            const stepVal = Math.max(1, Math.min(durVal, Number(fluctuation.stepSeconds) || 5));
            const hasTargetPreview =
              fluctuation.enabled &&
              Number.isFinite(startVal) &&
              startVal > 0 &&
              Number.isFinite(targetVal) &&
              targetVal > 0;
            const diff = hasTargetPreview ? targetVal - startVal : 0;
            const diffPct = hasTargetPreview ? (diff / startVal) * 100 : 0;
            const numSteps = Math.max(1, Math.round(durVal / stepVal));
            const perStep = hasTargetPreview ? Math.abs(diff) / numSteps : 0;
            const existingPlan = editing.fluctuationPlan;
            const remSec =
              existingPlan?.status === 'running' && existingPlan?.endsAt
                ? Math.max(0, Math.round((new Date(existingPlan.endsAt).getTime() - Date.now()) / 1000))
                : 0;

            return (
              <div className="rounded-2xl border border-[#16C784]/30 bg-[var(--surface-elevated)]/55 p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-sm font-bold text-[var(--text)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(fluctuation.enabled)}
                      onChange={(e) => setFluctuation({ ...fluctuation, enabled: e.target.checked })}
                      className="accent-[#16C784] w-4 h-4"
                    />
                    <Activity className="w-4 h-4 text-[#16C784]" />
                    Auto Price Fluctuation (Timed Move)
                  </label>
                  {existingPlan?.enabled && (
                    <button
                      type="button"
                      disabled={clearingPlan}
                      onClick={handleClearPlan}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#EA3943]/40 bg-[#EA3943]/10 text-[#EA3943] text-[11px] font-bold hover:bg-[#EA3943]/20 transition-colors"
                    >
                      <Square className="w-3 h-3" />
                      {clearingPlan ? 'Stopping...' : 'Stop & Resume Live'}
                    </button>
                  )}
                </div>

                {existingPlan?.enabled && (
                  <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                    Active plan:{' '}
                    <strong className={existingPlan.direction === 'down' ? 'text-[#EA3943]' : 'text-[#16C784]'}>
                      {formatCurrency(existingPlan.startPrice, form.currency)} → {formatCurrency(existingPlan.targetPrice, form.currency)}
                    </strong>{' '}
                    ({existingPlan.status === 'completed' ? 'Holding target' : `${remSec}s left`} · every {existingPlan.stepSeconds}s)
                  </p>
                )}

                {fluctuation.enabled && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] uppercase font-bold text-[var(--text-muted)] mr-1">Quick Set:</span>
                      {TARGET_PRESETS.map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => applyTargetPreset(pct)}
                          className={`px-2 py-0.5 rounded-md text-[11px] font-bold border transition-colors ${
                            pct < 0
                              ? 'border-[#EA3943]/35 bg-[#EA3943]/10 text-[#EA3943] hover:bg-[#EA3943]/20'
                              : 'border-[#16C784]/35 bg-[#16C784]/10 text-[#16C784] hover:bg-[#16C784]/20'
                          }`}
                        >
                          {pct > 0 ? `+${pct}%` : `${pct}%`}
                        </button>
                      ))}
                    </div>

                    <div className="grid sm:grid-cols-3 gap-3">
                      <div>
                        <label className="arthx-label">Target Price</label>
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          required={fluctuation.enabled}
                          value={fluctuation.targetPrice}
                          onChange={(e) => setFluctuation({ ...fluctuation, targetPrice: e.target.value })}
                          placeholder={String(Math.max(1, Number((startVal * 0.95).toFixed(2))))}
                          className="arthx-input tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="arthx-label">Duration (seconds)</label>
                        <input
                          type="number"
                          step="1"
                          min="2"
                          max="86400"
                          required={fluctuation.enabled}
                          value={fluctuation.durationSeconds}
                          onChange={(e) => setFluctuation({ ...fluctuation, durationSeconds: e.target.value })}
                          className="arthx-input tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="arthx-label">Step Every (seconds)</label>
                        <input
                          type="number"
                          step="1"
                          min="1"
                          max="300"
                          required={fluctuation.enabled}
                          value={fluctuation.stepSeconds}
                          onChange={(e) => setFluctuation({ ...fluctuation, stepSeconds: e.target.value })}
                          className="arthx-input tabular-nums"
                        />
                      </div>
                    </div>

                    <label className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(fluctuation.holdTarget)}
                        onChange={(e) => setFluctuation({ ...fluctuation, holdTarget: e.target.checked })}
                        className="accent-[#16C784] w-3.5 h-3.5"
                      />
                      Hold target price after reaching it (prevent live feed from resetting it)
                    </label>

                    {hasTargetPreview && (
                      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs tabular-nums">
                        <span className="font-semibold text-[var(--text-muted)]">Preview: </span>
                        <strong className="text-[var(--text)]">{formatCurrency(startVal, form.currency)}</strong>
                        {' → '}
                        <strong className={diff < 0 ? 'text-[#EA3943]' : diff > 0 ? 'text-[#16C784]' : 'text-[var(--text)]'}>
                          {formatCurrency(targetVal, form.currency)} ({formatSignedCurrency(diff, form.currency)} / {formatPercent(diffPct)})
                        </strong>
                        {' '}in <strong>{durVal}s</strong> · ~{formatCurrency(perStep, form.currency)}{' '}
                        {diff < 0 ? 'down' : diff > 0 ? 'up' : ''} every <strong>{stepVal}s</strong>.
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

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
