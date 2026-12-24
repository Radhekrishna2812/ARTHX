import { ResponsiveContainer, AreaChart, Area, YAxis } from 'recharts';

export default function MiniSparkline({ data = [], positive = true, height = 34 }) {
  if (!Array.isArray(data) || data.length < 2) {
    return <span className="text-xs text-[var(--text-muted)]">—</span>;
  }

  const color = positive ? '#16C784' : '#EA3943';
  const chartData = data.map((v, idx) => ({ i: idx, v: Number(v) }));
  const gradId = `sp-${positive ? 'up' : 'dn'}-${Math.round(chartData[0].v * 10)}`;

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 2, right: 0, left: 0, bottom: 2 }}>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.32} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <YAxis domain={['dataMin', 'dataMax']} hide />
          <Area
            type="monotone"
            dataKey="v"
            stroke={color}
            strokeWidth={1.75}
            fill={`url(#${gradId})`}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
