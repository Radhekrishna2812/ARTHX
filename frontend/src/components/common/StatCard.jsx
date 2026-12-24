import { TrendingUp, TrendingDown } from 'lucide-react';

export default function StatCard({
  label,
  value,
  subtext,
  trend,
  icon: Icon,
  accent = 'emerald',
  className = '',
}) {
  const accentMap = {
    emerald: 'bg-[#16C784]/12 text-[#16C784] border-[#16C784]/25',
    red: 'bg-[#EA3943]/12 text-[#EA3943] border-[#EA3943]/25',
    sky: 'bg-sky-500/12 text-sky-400 border-sky-400/25',
    amber: 'bg-amber-500/12 text-amber-400 border-amber-400/25',
    violet: 'bg-violet-500/12 text-violet-400 border-violet-400/25',
  };

  const trendNum = typeof trend === 'number' ? trend : null;
  const isPositive = trendNum !== null && trendNum >= 0;

  return (
    <div className={`arthx-card arthx-card-hover p-5 relative overflow-hidden ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] truncate">
            {label}
          </p>
          <p className="mt-2 text-2xl sm:text-[26px] font-display font-bold tracking-tight text-[var(--text)] tabular-nums">
            {value}
          </p>
        </div>
        {Icon && (
          <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${accentMap[accent] || accentMap.emerald}`}>
            <Icon className="w-5 h-5" />
          </div>
        )}
      </div>

      {(subtext || trendNum !== null) && (
        <div className="mt-3.5 flex items-center gap-2 flex-wrap">
          {trendNum !== null && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${
                isPositive
                  ? 'bg-[#16C784]/12 text-[#16C784]'
                  : 'bg-[#EA3943]/12 text-[#EA3943]'
              }`}
            >
              {isPositive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
              {isPositive ? '+' : ''}
              {trendNum.toFixed(2)}%
            </span>
          )}
          {subtext && <span className="text-xs text-[var(--text-muted)] truncate">{subtext}</span>}
        </div>
      )}
    </div>
  );
}
