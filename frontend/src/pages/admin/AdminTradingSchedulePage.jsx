import { useEffect, useState } from 'react';
import { Clock, Save, Activity } from 'lucide-react';
import { apiRequest } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { LoadingSpinner, ErrorBanner } from '../../components/common/StateFeedback.jsx';
import { formatDateTime } from '../../utils/formatters.js';

const DAYS = [
  { id: 0, label: 'Sun' },
  { id: 1, label: 'Mon' },
  { id: 2, label: 'Tue' },
  { id: 3, label: 'Wed' },
  { id: 4, label: 'Thu' },
  { id: 5, label: 'Fri' },
  { id: 6, label: 'Sat' },
];

const FLUCTUATION_PRESETS = [
  { label: 'Calm', tickIntervalSec: 10, maxStepPercent: 0.1, maxBandPercent: 0.8 },
  { label: 'Normal', tickIntervalSec: 5, maxStepPercent: 0.25, maxBandPercent: 1.8 },
  { label: 'Volatile', tickIntervalSec: 3, maxStepPercent: 0.75, maxBandPercent: 4.5 },
  { label: 'Heavy', tickIntervalSec: 2, maxStepPercent: 1.5, maxBandPercent: 10 },
];

export default function AdminTradingSchedulePage() {
  const toast = useToast();
  const [schedule, setSchedule] = useState(null);
  const [fluctuation, setFluctuation] = useState({
    enabled: true,
    tickIntervalSec: 5,
    maxStepPercent: 0.25,
    maxBandPercent: 1.8,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [savingFluc, setSavingFluc] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [schedRes, flucRes] = await Promise.all([
        apiRequest('/admin/schedule'),
        apiRequest('/admin/fluctuation'),
      ]);
      setSchedule(schedRes.data);
      if (flucRes?.data) setFluctuation(flucRes.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const toggleDay = (dayId) => {
    setSchedule((prev) => {
      const current = prev.tradingDays || [];
      const next = current.includes(dayId) ? current.filter((d) => d !== dayId) : [...current, dayId].sort();
      return { ...prev, tradingDays: next };
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest('/admin/schedule', {
        method: 'PUT',
        body: JSON.stringify(schedule),
      });
      setSchedule(res.data);
      toast.success(res.message);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveFluctuation = async (e) => {
    e.preventDefault();
    setSavingFluc(true);
    try {
      const res = await apiRequest('/admin/fluctuation', {
        method: 'PUT',
        body: JSON.stringify({
          enabled: Boolean(fluctuation.enabled),
          tickIntervalSec: Number(fluctuation.tickIntervalSec),
          maxStepPercent: Number(fluctuation.maxStepPercent),
          maxBandPercent: Number(fluctuation.maxBandPercent),
        }),
      });
      setFluctuation(res.data);
      toast.success(res.message);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingFluc(false);
    }
  };

  if (loading) return <LoadingSpinner />;
  if (error || !schedule) return <ErrorBanner message={error || 'Unable to load schedule.'} onRetry={load} />;

  const previewBase = 1000;
  const stepAmt = (previewBase * (Number(fluctuation.maxStepPercent) || 0)) / 100;
  const bandAmt = (previewBase * (Number(fluctuation.maxBandPercent) || 0)) / 100;

  return (
    <div className="max-w-3xl space-y-8">
      <form onSubmit={handleSave} className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold">Trading Schedule</h1>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Configure market open/close hours and trading days. Broker executions outside permitted hours are rejected on the server.
        </p>
      </div>

      <div className="arthx-card p-6 space-y-6">
        <div className="flex flex-wrap gap-6">
          <label className="inline-flex items-center gap-2.5 text-sm font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={schedule.tradingEnabled}
              onChange={(e) => setSchedule({ ...schedule, tradingEnabled: e.target.checked })}
              className="accent-[#16C784] w-4 h-4"
            />
            Enable Broker Trading Globally
          </label>
          <label className="inline-flex items-center gap-2.5 text-sm font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={schedule.enforceHours}
              onChange={(e) => setSchedule({ ...schedule, enforceHours: e.target.checked })}
              className="accent-[#16C784] w-4 h-4"
            />
            Block trades outside open/close hours
          </label>
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="arthx-label">Opening Time</label>
            <input
              type="time"
              required
              value={schedule.openTime}
              onChange={(e) => setSchedule({ ...schedule, openTime: e.target.value })}
              className="arthx-input"
            />
          </div>
          <div>
            <label className="arthx-label">Closing Time</label>
            <input
              type="time"
              required
              value={schedule.closeTime}
              onChange={(e) => setSchedule({ ...schedule, closeTime: e.target.value })}
              className="arthx-input"
            />
          </div>
          <div>
            <label className="arthx-label">Timezone</label>
            <input
              required
              value={schedule.timezone}
              onChange={(e) => setSchedule({ ...schedule, timezone: e.target.value })}
              className="arthx-input"
            />
          </div>
        </div>

        <div>
          <label className="arthx-label">Permitted Trading Days</label>
          <div className="flex flex-wrap gap-2 mt-1">
            {DAYS.map((day) => {
              const active = (schedule.tradingDays || []).includes(day.id);
              return (
                <button
                  key={day.id}
                  type="button"
                  onClick={() => toggleDay(day.id)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold border transition-colors ${
                    active
                      ? 'bg-[#16C784] text-[#062116] border-[#16C784]'
                      : 'bg-[var(--surface-elevated)] text-[var(--text-muted)] border-[var(--border)]'
                  }`}
                >
                  {day.label}
                </button>
              );
            })}
          </div>
        </div>

        {schedule.updatedAt && (
          <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" /> Last updated: {formatDateTime(schedule.updatedAt)}
          </p>
        )}

        <button type="submit" disabled={saving} className="arthx-btn-primary">
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save Trading Schedule'}
        </button>
      </div>
    </form>

      {/* Admin Live Stock Price Fluctuation Controls */}
      <form onSubmit={handleSaveFluctuation} className="space-y-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold flex items-center gap-2">
            <Activity className="w-5 h-5 text-[#16C784]" />
            Live Stock Price Fluctuation
          </h2>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Control how often stock prices fluctuate (seconds) and how strong the price movement/effect can be.
          </p>
        </div>

        <div className="arthx-card p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <label className="inline-flex items-center gap-2.5 text-sm font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(fluctuation.enabled)}
                onChange={(e) => setFluctuation({ ...fluctuation, enabled: e.target.checked })}
                className="accent-[#16C784] w-4 h-4"
              />
              Enable Live Price Fluctuation
            </label>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] uppercase font-bold text-[var(--text-muted)] mr-1">Presets:</span>
              {FLUCTUATION_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    setFluctuation((prev) => ({
                      ...prev,
                      tickIntervalSec: preset.tickIntervalSec,
                      maxStepPercent: preset.maxStepPercent,
                      maxBandPercent: preset.maxBandPercent,
                    }))
                  }
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text-muted)] hover:border-[#16C784] hover:text-[#16C784] transition-colors"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="arthx-label">Interval (seconds)</label>
              <input
                type="number"
                min="2"
                max="300"
                step="1"
                required
                value={fluctuation.tickIntervalSec}
                onChange={(e) => setFluctuation({ ...fluctuation, tickIntervalSec: e.target.value })}
                className="arthx-input tabular-nums"
              />
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">2 to 300 sec</p>
            </div>

            <div>
              <label className="arthx-label">Max Change / Tick (%)</label>
              <input
                type="number"
                min="0.01"
                max="10"
                step="0.01"
                required
                value={fluctuation.maxStepPercent}
                onChange={(e) => setFluctuation({ ...fluctuation, maxStepPercent: e.target.value })}
                className="arthx-input tabular-nums"
              />
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">0.01% to 10% per tick</p>
            </div>

            <div>
              <label className="arthx-label">Max Effect Range (%)</label>
              <input
                type="number"
                min="0.1"
                max="50"
                step="0.1"
                required
                value={fluctuation.maxBandPercent}
                onChange={(e) => setFluctuation({ ...fluctuation, maxBandPercent: e.target.value })}
                className="arthx-input tabular-nums"
              />
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">0.1% to 50% from base</p>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)]/60 p-4 text-xs text-[var(--text-muted)] tabular-nums space-y-1">
            <p className="font-bold text-[var(--text)]">Live Preview (Example ₹1,000.00 stock)</p>
            <p>
              Updates every <strong className="text-[var(--text)]">{fluctuation.tickIntervalSec || 0}s</strong> ·
              Each tick moves up to <strong className="text-[#16C784]">±₹{stepAmt.toFixed(2)}</strong> (±{fluctuation.maxStepPercent || 0}%) ·
              Total allowed range: <strong className="text-[var(--text)]">₹{(previewBase - bandAmt).toFixed(2)} – ₹{(previewBase + bandAmt).toFixed(2)}</strong> (±{fluctuation.maxBandPercent || 0}%).
            </p>
            <p>Indices automatically move at half the stock step size for realistic market behavior.</p>
          </div>

          {fluctuation.updatedAt && (
            <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              Last updated: {formatDateTime(fluctuation.updatedAt)}
              {fluctuation.updatedByName ? ` by ${fluctuation.updatedByName}` : ''}
            </p>
          )}

          <button type="submit" disabled={savingFluc} className="arthx-btn-primary">
            <Save className="w-4 h-4" />
            {savingFluc ? 'Saving...' : 'Save Fluctuation Settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
