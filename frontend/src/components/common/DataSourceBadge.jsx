const SOURCE_META = {
  live: {
    label: 'LIVE',
    dot: 'bg-[#16C784] animate-pulse',
    style: 'bg-[#16C784]/15 text-[#16C784] border-[#16C784]/35',
    title: 'Real-time quote from connected external market feed',
  },
  delayed: {
    label: 'DELAYED',
    dot: 'bg-sky-400',
    style: 'bg-sky-500/15 text-sky-400 border-sky-400/35',
    title: 'Delayed quote from external market data provider',
  },
  historical: {
    label: 'HISTORICAL',
    dot: 'bg-indigo-400',
    style: 'bg-indigo-500/15 text-indigo-400 border-indigo-400/35',
    title: 'Historical recorded price data',
  },
  simulated: {
    label: 'SIMULATED',
    dot: 'bg-amber-400',
    style: 'bg-amber-500/15 text-amber-400 border-amber-400/35',
    title: 'Sample demonstration data — not live exchange feed',
  },
  manual: {
    label: 'MANUAL',
    dot: 'bg-slate-400',
    style: 'bg-slate-500/15 text-slate-400 border-slate-400/35',
    title: 'Manually entered and verified by a Broker',
  },
};

export default function DataSourceBadge({ source = 'simulated', size = 'xs' }) {
  const key = String(source || 'simulated').toLowerCase();
  const meta = SOURCE_META[key] || SOURCE_META.manual;
  const padding = size === 'sm' ? 'px-2.5 py-1 text-[11px]' : 'px-2 py-0.5 text-[10px]';

  return (
    <span
      title={meta.title}
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold tracking-wider uppercase ${padding} ${meta.style}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} />
      {meta.label}
    </span>
  );
}
