import { useEffect, useState } from 'react';
import { Clock, Save } from 'lucide-react';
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

export default function AdminTradingSchedulePage() {
  const toast = useToast();
  const [schedule, setSchedule] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest('/admin/schedule');
      setSchedule(res.data);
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

  if (loading) return <LoadingSpinner />;
  if (error || !schedule) return <ErrorBanner message={error || 'Unable to load schedule.'} onRetry={load} />;

  return (
    <form onSubmit={handleSave} className="max-w-3xl space-y-6">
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
  );
}
