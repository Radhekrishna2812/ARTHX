import { useEffect, useState } from 'react';
import { Search, ScrollText } from 'lucide-react';
import { apiRequest } from '../../services/api.js';
import { LoadingSpinner, ErrorBanner, EmptyState } from '../../components/common/StateFeedback.jsx';
import { formatDateTime } from '../../utils/formatters.js';

const ACTION_STYLE = {
  CREATE: 'bg-[#16C784]/12 text-[#16C784]',
  UPDATE: 'bg-sky-500/12 text-sky-400',
  DELETE: 'bg-[#EA3943]/12 text-[#EA3943]',
  STATUS_CHANGE: 'bg-amber-400/15 text-amber-400',
  PUBLISH: 'bg-emerald-500/15 text-emerald-400',
  UNPUBLISH: 'bg-slate-500/15 text-slate-300',
  LOGIN: 'bg-violet-500/12 text-violet-400',
  EXPORT: 'bg-indigo-500/12 text-indigo-400',
  SYNC: 'bg-teal-500/12 text-teal-400',
};

export default function ActivityLogsPage() {
  const [logs, setLogs] = useState([]);
  const [entityTypes, setEntityTypes] = useState([]);
  const [search, setSearch] = useState('');
  const [action, setAction] = useState('all');
  const [entityType, setEntityType] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({ limit: '80' });
      if (search.trim()) qs.set('search', search.trim());
      if (action !== 'all') qs.set('action', action);
      if (entityType !== 'all') qs.set('entityType', entityType);
      const res = await apiRequest(`/activity-logs?${qs.toString()}`);
      setLogs(res.data || []);
      if (res.filters?.entityTypes) setEntityTypes(res.filters.entityTypes);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, action, entityType]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold">Activity Logs</h1>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Audit trail recording every broker create, update, delete, status, publish, and export operation.
        </p>
      </div>

      <div className="arthx-card p-4 grid sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search broker or description..." className="arthx-input pl-10" />
        </div>
        <select value={action} onChange={(e) => setAction(e.target.value)} className="arthx-input">
          <option value="all">All Actions</option>
          {Object.keys(ACTION_STYLE).map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
        <select value={entityType} onChange={(e) => setEntityType(e.target.value)} className="arthx-input">
          <option value="all">All Modules</option>
          {entityTypes.map((e) => <option key={e} value={e}>{e}</option>)}
        </select>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingSpinner />
      ) : logs.length === 0 ? (
        <EmptyState icon={ScrollText} title="No matching activity logs" description="Broker actions will automatically appear here." />
      ) : (
        <div className="arthx-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-elevated)]/60 text-xs uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="text-left px-5 py-3.5">Action</th>
                  <th className="text-left px-4 py-3.5">Module</th>
                  <th className="text-left px-4 py-3.5">Description</th>
                  <th className="text-left px-4 py-3.5">Broker</th>
                  <th className="text-right px-5 py-3.5">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {logs.map((log) => (
                  <tr key={log._id} className="hover:bg-[var(--surface-elevated)]/45">
                    <td className="px-5 py-3.5">
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${ACTION_STYLE[log.action] || 'bg-slate-500/15 text-slate-300'}`}>
                        {log.action}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold capitalize">{log.entityType}</td>
                    <td className="px-4 py-3.5 text-xs text-[var(--text-muted)] max-w-md">{log.description}</td>
                    <td className="px-4 py-3.5 text-xs">
                      <p className="font-semibold text-[var(--text)]">{log.brokerName}</p>
                      <p className="text-[11px] text-[var(--text-muted)]">{log.brokerEmail}</p>
                    </td>
                    <td className="px-5 py-3.5 text-right text-xs text-[var(--text-muted)] whitespace-nowrap tabular-nums">
                      {formatDateTime(log.timestamp)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
