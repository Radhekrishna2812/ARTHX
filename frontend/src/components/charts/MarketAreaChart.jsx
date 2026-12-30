import { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import { BarChart3, LineChart, Radio } from 'lucide-react';
import { formatDate, formatNumber, formatCompact } from '../../utils/formatters.js';

const BULL_COLOR = '#16C784';
const BEAR_COLOR = '#EA3943';

function CandlestickShape(props) {
  const { x = 0, y = 0, width = 0, height = 0, payload, index, totalCount } = props;
  if (!payload) return null;

  const open = Number(payload.open ?? payload.close);
  const close = Number(payload.close);
  const high = Number(payload.high ?? Math.max(open, close));
  const low = Number(payload.low ?? Math.min(open, close));

  if (!Number.isFinite(open) || !Number.isFinite(close) || !Number.isFinite(high) || !Number.isFinite(low)) {
    return null;
  }

  const isBull = close >= open;
  const color = isBull ? BULL_COLOR : BEAR_COLOR;
  const span = high - low;
  const centerX = x + width / 2;
  const isLast = index === totalCount - 1;

  const safeHeight = Math.abs(height);
  const topY = height >= 0 ? y : y + height;

  const scale = span > 0 ? safeHeight / span : 0;
  const bodyTop = span > 0 ? topY + (high - Math.max(open, close)) * scale : topY;
  const bodyBottom = span > 0 ? topY + (high - Math.min(open, close)) * scale : topY;
  const bodyHeight = Math.max(3, bodyBottom - bodyTop);
  const bodyWidth = Math.max(4, Math.min(width * 0.66, 26));
  const bodyX = centerX - bodyWidth / 2;

  return (
    <g>
      {isLast && (
        <rect
          x={bodyX - 2}
          y={bodyTop - 2}
          width={bodyWidth + 4}
          height={bodyHeight + 4}
          rx={3}
          fill={color}
          fillOpacity={0.2}
        />
      )}
      {/* High-Low Wick */}
      <line
        x1={centerX}
        x2={centerX}
        y1={topY}
        y2={topY + safeHeight}
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
      />
      {/* Open-Close Body */}
      <rect
        x={bodyX}
        y={bodyTop}
        width={bodyWidth}
        height={bodyHeight}
        rx={1.5}
        fill={color}
        fillOpacity={isBull ? 0.95 : 0.95}
        stroke={color}
        strokeWidth={0.8}
      />
    </g>
  );
}

function isIntradayTimestamp(val) {
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return false;
  return d.getUTCHours() !== 0 || d.getUTCMinutes() !== 0 || d.getUTCSeconds() !== 0;
}

function formatCandleLabel(val) {
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  if (isIntradayTimestamp(val)) {
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
  }
  return formatDate(val);
}

function CustomTooltip({ active, payload, label, currencyPrefix = '' }) {
  if (!active || !payload?.length) return null;
  const point = payload[0]?.payload || {};
  const open = Number(point.open ?? point.close);
  const close = Number(point.close);
  const isBull = close >= open;
  const diff = close - open;
  const change = open > 0 ? (diff / open) * 100 : 0;

  return (
    <div className="rounded-xl border border-slate-700/80 bg-[#0D1524]/95 backdrop-blur-md px-3.5 py-2.5 shadow-2xl text-xs">
      <div className="flex items-center justify-between gap-4 mb-2">
        <p className="font-semibold text-slate-300">{formatCandleLabel(label)}</p>
        <span
          className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
            isBull ? 'bg-[#16C784]/15 text-[#16C784]' : 'bg-[#EA3943]/15 text-[#EA3943]'
          }`}
        >
          {isBull ? 'BULL ' : 'BEAR '}
          {isBull ? '+' : ''}
          {change.toFixed(2)}%
        </span>
      </div>
      <div className="space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-5">
          <span className="text-slate-400">Open</span>
          <span className="text-slate-200">{currencyPrefix}{formatNumber(open)}</span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span className="text-slate-400">High</span>
          <span className="text-[#16C784] font-semibold">{currencyPrefix}{formatNumber(point.high ?? Math.max(open, close))}</span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span className="text-slate-400">Low</span>
          <span className="text-[#EA3943] font-semibold">{currencyPrefix}{formatNumber(point.low ?? Math.min(open, close))}</span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span className="text-slate-400">Close</span>
          <span className={`font-bold ${isBull ? 'text-[#16C784]' : 'text-[#EA3943]'}`}>
            {currencyPrefix}{formatNumber(close)}
          </span>
        </div>
        {point.volume > 0 && (
          <div className="flex items-center justify-between gap-5 pt-1 border-t border-slate-700/60">
            <span className="text-slate-400">Volume</span>
            <span className="text-slate-200">{formatCompact(point.volume)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export default function MarketAreaChart({
  data = [],
  height = 300,
  positive = true,
  currencyPrefix = '',
  showVolume = false,
  defaultChartType = 'candles',
  enableLiveSimulation = true,
}) {
  const [chartType, setChartType] = useState(defaultChartType);
  const [liveData, setLiveData] = useState(data);
  const [lastTickDir, setLastTickDir] = useState(positive ? 'up' : 'down');

  useEffect(() => {
    const incoming = Array.isArray(data) ? data : [];
    setLiveData((prev) => {
      if (prev.length && incoming.length) {
        const prevClose = Number(prev[prev.length - 1]?.close ?? 0);
        const nextClose = Number(incoming[incoming.length - 1]?.close ?? 0);
        if (nextClose > prevClose) setLastTickDir('up');
        else if (nextClose < prevClose) setLastTickDir('down');
      }
      return incoming;
    });
  }, [data]);

  // Subtle live-terminal micro-ticks only when backend data is strictly simulated
  useEffect(() => {
    if (!enableLiveSimulation || !Array.isArray(data) || data.length === 0) return;
    const isSim = data[data.length - 1]?.dataSource === 'simulated';
    if (!isSim) return;

    const timer = setInterval(() => {
      setLiveData((prev) => {
        if (!prev.length) return prev;
        const copy = [...prev];
        const last = { ...copy[copy.length - 1] };
        const base = Number(last.close || last.open || 100);
        const pct = (Math.random() - 0.5) * 0.0024;
        const nextClose = Math.max(1, Number((base * (1 + pct)).toFixed(2)));
        last.close = nextClose;
        last.high = Number(Math.max(Number(last.high || nextClose), nextClose).toFixed(2));
        last.low = Number(Math.min(Number(last.low || nextClose), nextClose).toFixed(2));
        last.volume = Math.round(Number(last.volume || 0) + Math.random() * 8000);
        copy[copy.length - 1] = last;
        setLastTickDir(nextClose >= base ? 'up' : 'down');
        return copy;
      });
    }, 2500);

    return () => clearInterval(timer);
  }, [data, enableLiveSimulation]);

  const normalized = useMemo(() => {
    if (!Array.isArray(liveData)) return [];
    return liveData.map((d) => {
      const close = Number(d.close ?? 0);
      const open = Number(d.open ?? close);
      const high = Number(d.high ?? Math.max(open, close));
      const low = Number(d.low ?? Math.min(open, close));
      return {
        ...d,
        open,
        high,
        low,
        close,
        isBull: close >= open,
        candleRange: [low, high],
      };
    });
  }, [liveData]);

  const yDomain = useMemo(() => {
    if (!normalized.length) return ['auto', 'auto'];
    let minLow = Infinity;
    let maxHigh = -Infinity;
    for (const d of normalized) {
      if (d.low < minLow) minLow = d.low;
      if (d.high > maxHigh) maxHigh = d.high;
    }
    if (!Number.isFinite(minLow) || !Number.isFinite(maxHigh)) return ['auto', 'auto'];
    const pad = Math.max((maxHigh - minLow) * 0.1, minLow * 0.003);
    return [Number((minLow - pad).toFixed(2)), Number((maxHigh + pad).toFixed(2))];
  }, [normalized]);

  if (!normalized.length) {
    return (
      <div
        style={{ height }}
        className="flex items-center justify-center rounded-xl border border-dashed border-[var(--border)] text-sm text-[var(--text-muted)]"
      >
        No historical chart data available for this range.
      </div>
    );
  }

  const lastCandle = normalized[normalized.length - 1];
  const lastColor = lastCandle.isBull ? BULL_COLOR : BEAR_COLOR;
  const lineColor = positive ? BULL_COLOR : BEAR_COLOR;
  const gradId = positive ? 'arthxAreaPos' : 'arthxAreaNeg';
  const bullCount = normalized.filter((c) => c.isBull).length;
  const bearCount = normalized.length - bullCount;

  const formatTick = (val) => {
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return '';
    if (isIntradayTimestamp(val)) {
      return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });
    }
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  };

  return (
    <div className="space-y-3">
      {/* Live-market status & Chart Type bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3 text-[11px]">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-bold tabular-nums transition-colors ${
              lastTickDir === 'up'
                ? 'border-[#16C784]/40 bg-[#16C784]/12 text-[#16C784]'
                : 'border-[#EA3943]/40 bg-[#EA3943]/12 text-[#EA3943]'
            }`}
          >
            <Radio className="w-3 h-3 animate-pulse" />
            {currencyPrefix}{formatNumber(lastCandle.close)}
          </span>
          <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#16C784]" /> Bull ({bullCount})
          </span>
          <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#EA3943]" /> Bear ({bearCount})
          </span>
        </div>

        <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-0.5">
          <button
            type="button"
            onClick={() => setChartType('candles')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
              chartType === 'candles'
                ? 'bg-[#16C784] text-[#062116]'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" /> Candles
          </button>
          <button
            type="button"
            onClick={() => setChartType('line')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
              chartType === 'line'
                ? 'bg-[#16C784] text-[#062116]'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <LineChart className="w-3.5 h-3.5" /> Line
          </button>
        </div>
      </div>

      {/* Main Price Chart */}
      <div style={{ width: '100%', height }}>
        <ResponsiveContainer width="100%" height="100%">
          {chartType === 'candles' ? (
            <BarChart data={normalized} margin={{ top: 12, right: 18, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={formatTick}
                tick={{ fill: '#94A3B8', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                minTickGap={22}
              />
              <YAxis
                domain={yDomain}
                tickFormatter={(v) => `${currencyPrefix}${formatCompact(v)}`}
                tick={{ fill: '#94A3B8', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={66}
              />
              <ReferenceLine
                y={lastCandle.close}
                stroke={lastColor}
                strokeDasharray="4 4"
                strokeOpacity={0.75}
                label={{
                  value: `${currencyPrefix}${formatNumber(lastCandle.close)}`,
                  position: 'insideBottomRight',
                  dy: -6,
                  fill: lastColor,
                  fontSize: 11,
                  fontWeight: 700,
                }}
              />
              <Tooltip
                cursor={{ fill: 'rgba(148,163,184,0.08)' }}
                content={<CustomTooltip currencyPrefix={currencyPrefix} />}
              />
              <Bar
                dataKey="candleRange"
                shape={<CandlestickShape totalCount={normalized.length} />}
                isAnimationActive={false}
              />
            </BarChart>
          ) : (
            <AreaChart data={normalized} margin={{ top: 12, right: 18, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={lineColor} stopOpacity={0.34} />
                  <stop offset="100%" stopColor={lineColor} stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={formatTick}
                tick={{ fill: '#94A3B8', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                minTickGap={22}
              />
              <YAxis
                domain={yDomain}
                tickFormatter={(v) => `${currencyPrefix}${formatCompact(v)}`}
                tick={{ fill: '#94A3B8', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={66}
              />
              <ReferenceLine y={lastCandle.close} stroke={lastColor} strokeDasharray="4 4" strokeOpacity={0.7} />
              <Tooltip content={<CustomTooltip currencyPrefix={currencyPrefix} />} />
              <Area
                type="monotone"
                dataKey="close"
                stroke={lineColor}
                strokeWidth={2.2}
                fill={`url(#${gradId})`}
                activeDot={{ r: 5, fill: lineColor, stroke: '#101827', strokeWidth: 2 }}
              />
            </AreaChart>
          )}
        </ResponsiveContainer>
      </div>

      {/* Matching Bullish/Bearish Volume Bars */}
      {showVolume && (
        <div style={{ width: '100%', height: 95 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={normalized} margin={{ top: 0, right: 18, left: 66, bottom: 0 }}>
              <XAxis dataKey="date" hide />
              <YAxis hide />
              <Tooltip
                cursor={{ fill: 'rgba(148,163,184,0.08)' }}
                content={({ active, payload }) =>
                  active && payload?.length ? (
                    <div className="rounded-lg border border-slate-700 bg-[#101827] px-2.5 py-1.5 text-xs text-slate-200 tabular-nums">
                      Vol: {formatCompact(payload[0].value)}
                    </div>
                  ) : null
                }
              />
              <Bar dataKey="volume" radius={[3, 3, 0, 0]} isAnimationActive={false}>
                {normalized.map((entry, idx) => (
                  <Cell
                    key={`vol-${idx}`}
                    fill={entry.isBull ? BULL_COLOR : BEAR_COLOR}
                    fillOpacity={0.62}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
