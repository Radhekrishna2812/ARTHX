import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from 'recharts';

export default function SectorBarChart({ data = [], height = 270, dataKey = 'avgChange', unit = '%' }) {
  if (!data.length) {
    return (
      <div
        style={{ height }}
        className="flex items-center justify-center rounded-xl border border-dashed border-[var(--border)] text-sm text-[var(--text-muted)]"
      >
        No sector breakdown available.
      </div>
    );
  }

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 12, left: -8, bottom: 20 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
          <XAxis
            dataKey="sector"
            tick={{ fill: '#94A3B8', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            interval={0}
            angle={-18}
            textAnchor="end"
          />
          <YAxis
            tick={{ fill: '#94A3B8', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v) => `${v}${unit}`}
          />
          <Tooltip
            cursor={{ fill: 'rgba(148,163,184,0.08)' }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const d = payload[0].payload;
              const val = Number(d[dataKey] ?? 0);
              return (
                <div className="rounded-xl border border-slate-700 bg-[#101827] px-3 py-2 text-xs text-[#F5F7FA] shadow-xl">
                  <p className="font-semibold mb-1">{d.sector}</p>
                  <p className={val >= 0 ? 'text-[#16C784] font-bold' : 'text-[#EA3943] font-bold'}>
                    {dataKey === 'avgChange' || dataKey === 'avgChangePercent'
                      ? `${val >= 0 ? '+' : ''}${val.toFixed(2)}% avg change`
                      : `${val} listing(s)`}
                  </p>
                </div>
              );
            }}
          />
          <Bar dataKey={dataKey} radius={[6, 6, 0, 0]} maxBarSize={42}>
            {data.map((entry, idx) => {
              const val = Number(entry[dataKey] ?? 0);
              const isChangeMetric = dataKey === 'avgChange' || dataKey === 'avgChangePercent';
              const fill = isChangeMetric ? (val >= 0 ? '#16C784' : '#EA3943') : '#16C784';
              return <Cell key={`cell-${idx}`} fill={fill} fillOpacity={0.88} />;
            })}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
