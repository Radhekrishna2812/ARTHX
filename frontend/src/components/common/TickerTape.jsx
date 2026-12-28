import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../../services/api.js';
import { formatNumber, formatPercent } from '../../utils/formatters.js';
import { useLiveSync } from '../../utils/liveSync.js';

export default function TickerTape() {
  const [items, setItems] = useState([]);
  const [marketStatus, setMarketStatus] = useState('open');
  const [activeMode, setActiveMode] = useState('simulated');

  const loadTicker = async () => {
    try {
      const res = await apiRequest('/market/overview');
      if (!res?.data) return;
      setMarketStatus(res.data.marketStatus || 'open');
      setActiveMode(res.data.activeDataMode || 'simulated');
      const idxItems = (res.data.indices || []).map((i) => ({
        label: i.name,
        symbol: i.symbol,
        numericValue: Number(i.value || 0),
        changePercent: Number(i.changePercent || 0),
        href: '/market-overview',
        source: i.dataSource,
      }));
      const stockItems = (res.data.featuredStocks || []).slice(0, 6).map((s) => ({
        label: s.symbol,
        symbol: s.symbol,
        numericValue: Number(s.currentPrice || 0),
        changePercent: Number(s.changePercent || 0),
        href: `/stocks/${s.symbol}`,
        source: s.dataSource,
      }));
      setItems([...idxItems, ...stockItems]);
    } catch {
      // ignore transient errors
    }
  };

  useEffect(() => {
    loadTicker();
  }, []);

  useLiveSync(loadTicker, { intervalMs: 5000 });

  // Gentle simulated ticks only when platform mode is simulated and for simulated items
  useEffect(() => {
    if (!items.length || marketStatus !== 'open' || activeMode !== 'simulated') return;
    const timer = setInterval(() => {
      setItems((prev) =>
        prev.map((item) => {
          if (item.source !== 'simulated') return item;
          const delta = (Math.random() - 0.49) * 0.0025;
          const nextVal = Math.max(1, item.numericValue * (1 + delta));
          const nextPct = item.changePercent + delta * 100;
          return {
            ...item,
            numericValue: Number(nextVal.toFixed(2)),
            changePercent: Number(nextPct.toFixed(2)),
          };
        })
      );
    }, 2800);
    return () => clearInterval(timer);
  }, [items.length, marketStatus, activeMode]);

  if (!items.length) return null;
  const loop = [...items, ...items];
  const isOpen = marketStatus === 'open';
  const sourceLabel = items[0]?.source?.toUpperCase() || 'DATA';

  return (
    <div className="ticker-wrap w-full overflow-hidden border-b border-[var(--border)] bg-[#0E1626] text-[#F5F7FA]">
      <div className="flex items-center">
        <div className="shrink-0 z-10 px-3 py-2 bg-[#101827] border-r border-slate-800 flex items-center gap-2">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              isOpen ? 'bg-[#16C784] animate-pulse' : 'bg-amber-400'
            }`}
          />
          <span className="text-[10px] font-bold uppercase tracking-widest text-[#16C784]">
            {isOpen ? 'OPEN' : marketStatus.toUpperCase()}
          </span>
          <span className="text-[9px] font-semibold uppercase tracking-wider text-amber-300/90 border-l border-slate-700 pl-2">
            {sourceLabel}
          </span>
        </div>
        <div className="flex-1 overflow-hidden">
          <div className="ticker-track flex items-center gap-8 whitespace-nowrap py-2 px-4 animate-ticker w-max">
            {loop.map((item, idx) => {
              const pos = item.changePercent >= 0;
              return (
                <Link
                  key={`${item.symbol}-${idx}`}
                  to={item.href}
                  className="inline-flex items-center gap-2 text-xs hover:opacity-80 transition-opacity"
                >
                  <span className="font-semibold text-slate-200">{item.label}</span>
                  <span className="text-slate-300 tabular-nums">{formatNumber(item.numericValue)}</span>
                  <span
                    className={`font-semibold tabular-nums ${
                      pos ? 'text-[#16C784]' : 'text-[#EA3943]'
                    }`}
                  >
                    {formatPercent(item.changePercent)}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
