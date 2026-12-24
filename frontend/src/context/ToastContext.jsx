import { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertTriangle, Info, XCircle, X } from 'lucide-react';

const ToastContext = createContext(null);

const STYLES = {
  success: {
    icon: CheckCircle2,
    border: 'border-[#16C784]/40',
    accent: 'text-[#16C784]',
  },
  error: {
    icon: XCircle,
    border: 'border-[#EA3943]/40',
    accent: 'text-[#EA3943]',
  },
  warning: {
    icon: AlertTriangle,
    border: 'border-amber-400/40',
    accent: 'text-amber-400',
  },
  info: {
    icon: Info,
    border: 'border-sky-400/40',
    accent: 'text-sky-400',
  },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const remove = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message, type = 'success', duration = 3800) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-4), { id, message, type }]);
      setTimeout(() => remove(id), duration);
    },
    [remove]
  );

  const api = {
    success: (msg) => showToast(msg, 'success'),
    error: (msg) => showToast(msg, 'error', 4800),
    warning: (msg) => showToast(msg, 'warning'),
    info: (msg) => showToast(msg, 'info'),
  };

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {toasts.map((toast) => {
          const cfg = STYLES[toast.type] || STYLES.info;
          const Icon = cfg.icon;
          return (
            <div
              key={toast.id}
              className={`pointer-events-auto flex items-start gap-3 rounded-xl border ${cfg.border} bg-[#101827]/95 dark:bg-[#151F30]/95 backdrop-blur-md px-4 py-3 text-sm text-[#F5F7FA] shadow-glass animate-slide-up`}
            >
              <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${cfg.accent}`} />
              <p className="flex-1 leading-snug">{toast.message}</p>
              <button
                onClick={() => remove(toast.id)}
                className="text-slate-400 hover:text-white transition-colors"
                aria-label="Dismiss notification"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
