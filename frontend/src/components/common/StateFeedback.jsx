import { AlertCircle, Inbox, Loader2 } from 'lucide-react';

export function LoadingSpinner({ label = 'Loading market data...', className = '' }) {
  return (
    <div className={`flex flex-col items-center justify-center py-12 gap-3 text-[var(--text-muted)] ${className}`}>
      <Loader2 className="w-7 h-7 animate-spin text-[#16C784]" />
      <p className="text-sm">{label}</p>
    </div>
  );
}

export function PageLoader() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <LoadingSpinner label="Loading ARTHX workspace..." />
    </div>
  );
}

export function ErrorBanner({ message, onRetry }) {
  return (
    <div className="rounded-2xl border border-[#EA3943]/35 bg-[#EA3943]/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-[#EA3943] shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-semibold text-[#EA3943]">Unable to load data</p>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button onClick={onRetry} className="arthx-btn-secondary shrink-0 text-xs py-2">
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title = 'No records found', description, action }) {
  return (
    <div className="arthx-card p-10 text-center flex flex-col items-center justify-center gap-3">
      <div className="w-12 h-12 rounded-2xl bg-[var(--surface-elevated)] border border-[var(--border)] flex items-center justify-center">
        <Icon className="w-6 h-6 text-[var(--text-muted)]" />
      </div>
      <h4 className="text-base font-semibold text-[var(--text)]">{title}</h4>
      {description && <p className="text-sm text-[var(--text-muted)] max-w-md">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
