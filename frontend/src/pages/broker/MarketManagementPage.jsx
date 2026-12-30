import { useEffect, useState } from 'react';
import { Activity, RefreshCw, Save, Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { LoadingSpinner, ErrorBanner } from '../../components/common/StateFeedback.jsx';
import { formatDateTime } from '../../utils/formatters.js';

export default function MarketManagementPage() {
  const toast = useToast();
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest('/market/config');
      setConfig(res.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest('/market/config', {
        method: 'PUT',
        body: JSON.stringify({
          marketStatus: config.marketStatus,
          statusMessage: config.statusMessage,
          activeDataMode: config.activeDataMode,
          defaultCurrency: config.defaultCurrency,
          exchanges: config.exchanges,
        }),
      });
      setConfig((prev) => ({ ...prev, ...res.data }));
      toast.success(res.message);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await apiRequest('/market/sync', { method: 'POST' });
      toast.info(res.message);
      load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSyncing(false);
    }
  };

  const updateExchange = (index, field, value) => {
    setConfig((prev) => {
      const next = [...(prev.exchanges || [])];
      next[index] = { ...next[index], [field]: value };
      return { ...prev, exchanges: next };
    });
  };

  const addExchange = () => {
    setConfig((prev) => ({
      ...prev,
      exchanges: [
        ...(prev.exchanges || []),
        {
          code: 'NEWEX',
          name: 'New Stock Exchange',
          country: 'India',
          timezone: 'Asia/Kolkata',
          openTime: '09:15',
          closeTime: '15:30',
          currency: 'INR',
          status: 'closed',
          description: '',
        },
      ],
    }));
  };

  const removeExchange = (idx) => {
    setConfig((prev) => ({
      ...prev,
      exchanges: prev.exchanges.filter((_, i) => i !== idx),
    }));
  };

  if (loading) return <LoadingSpinner />;
  if (error || !config) return <ErrorBanner message={error || 'Unable to load market settings.'} onRetry={load} />;

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold">Market Management</h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Control session status, active data transparency label, exchanges, and external feed synchronization.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={handleSync} disabled={syncing} className="arthx-btn-secondary">
            <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Checking Feed...' : 'Sync External Feed'}
          </button>
          <button type="submit" disabled={saving} className="arthx-btn-primary">
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Market State'}
          </button>
        </div>
      </div>

      {/* External Feed Status */}
      <div className="arthx-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Activity className="w-5 h-5 text-[#16C784] mt-0.5" />
          <div>
            <p className="text-sm font-bold">
              External Data Provider:{' '}
              <span className={config.providerStatus?.connected ? 'text-[#16C784]' : 'text-amber-400'}>
                {config.providerStatus?.connected ? config.providerStatus.provider.toUpperCase() : 'Not Connected'}
              </span>
              {config.providerStatus?.liveFluctuation && (
                <span className="ml-2 inline-flex items-center rounded-full bg-[#16C784]/15 px-2 py-0.5 text-[10px] font-bold uppercase text-[#16C784]">
                  Live Fluctuation On
                </span>
              )}
            </p>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">{config.providerStatus?.message}</p>
          </div>
        </div>
        <p className="text-xs text-[var(--text-muted)]">Last synced: {formatDateTime(config.lastSyncedAt)}</p>
      </div>

      <div className="arthx-card p-6 grid sm:grid-cols-3 gap-5">
        <div>
          <label className="arthx-label">Global Market Status</label>
          <select
            value={config.marketStatus}
            onChange={(e) => setConfig({ ...config, marketStatus: e.target.value })}
            className="arthx-input"
          >
            <option value="open">Open</option>
            <option value="pre-open">Pre-Open</option>
            <option value="closed">Closed</option>
            <option value="after-hours">After-Hours</option>
            <option value="holiday">Market Holiday</option>
            <option value="maintenance">Maintenance</option>
          </select>
        </div>
        <div>
          <label className="arthx-label">Default Data Source Label</label>
          <select
            value={config.activeDataMode}
            onChange={(e) => setConfig({ ...config, activeDataMode: e.target.value })}
            className="arthx-input"
          >
            <option value="simulated">Simulated</option>
            <option value="manual">Manual</option>
            <option value="historical">Historical</option>
            <option value="delayed">Delayed</option>
            <option value="live">Live</option>
          </select>
        </div>
        <div>
          <label className="arthx-label">Default Currency</label>
          <select
            value={config.defaultCurrency}
            onChange={(e) => setConfig({ ...config, defaultCurrency: e.target.value })}
            className="arthx-input"
          >
            <option value="INR">INR (₹)</option>
            <option value="USD">USD ($)</option>
            <option value="EUR">EUR (€)</option>
          </select>
        </div>
        <div className="sm:col-span-3">
          <label className="arthx-label">Market Status Banner Message</label>
          <input
            value={config.statusMessage || ''}
            onChange={(e) => setConfig({ ...config, statusMessage: e.target.value })}
            className="arthx-input"
          />
        </div>
      </div>

      {/* Exchanges */}
      <div className="arthx-card p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-lg">Configured Exchanges</h2>
          <button type="button" onClick={addExchange} className="arthx-btn-secondary text-xs py-2">
            <Plus className="w-3.5 h-3.5" /> Add Exchange
          </button>
        </div>
        <div className="space-y-4">
          {(config.exchanges || []).map((ex, idx) => (
            <div key={idx} className="rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)]/40 p-4 space-y-3">
              <div className="grid sm:grid-cols-4 gap-3">
                <input value={ex.code} onChange={(e) => updateExchange(idx, 'code', e.target.value.toUpperCase())} placeholder="Code" className="arthx-input font-bold" />
                <input value={ex.name} onChange={(e) => updateExchange(idx, 'name', e.target.value)} placeholder="Exchange name" className="arthx-input sm:col-span-2" />
                <select value={ex.status} onChange={(e) => updateExchange(idx, 'status', e.target.value)} className="arthx-input">
                  <option value="open">Open</option>
                  <option value="pre-open">Pre-Open</option>
                  <option value="closed">Closed</option>
                  <option value="holiday">Holiday</option>
                  <option value="maintenance">Maintenance</option>
                </select>
              </div>
              <div className="grid sm:grid-cols-5 gap-3 items-center">
                <input value={ex.country} onChange={(e) => updateExchange(idx, 'country', e.target.value)} placeholder="Country" className="arthx-input text-xs" />
                <input value={ex.openTime} onChange={(e) => updateExchange(idx, 'openTime', e.target.value)} placeholder="09:15" className="arthx-input text-xs" />
                <input value={ex.closeTime} onChange={(e) => updateExchange(idx, 'closeTime', e.target.value)} placeholder="15:30" className="arthx-input text-xs" />
                <input value={ex.currency} onChange={(e) => updateExchange(idx, 'currency', e.target.value.toUpperCase())} placeholder="INR" className="arthx-input text-xs" />
                <button type="button" onClick={() => removeExchange(idx)} className="arthx-btn-danger py-2 text-xs">
                  <Trash2 className="w-3.5 h-3.5" /> Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </form>
  );
}
