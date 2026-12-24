import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, Legend } from 'recharts';

const PALETTE = ['#16C784', '#38BDF8', '#A78BFA', '#F59E0B', '#EA3943', '#14B8A6', '#F472B6'];

export default function DataDistributionPie({ data = [], height = 260 }) {
  if (!data.length) {
    return (
      <div
        style={{ height }}
        className="flex items-center justify-center rounded-xl border border-dashed border-[var(--border)] text-sm text-[var(--text-muted)]"
      >
        No distribution data yet.
      </div>
    );
  }

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="46%"
            innerRadius={56}
            outerRadius={86}
            paddingAngle={3}
            stroke="none"
          >
            {data.map((_, idx) => (
              <Cell key={`p-${idx}`} fill={PALETTE[idx % PALETTE.length]} />
            ))}
          </Pie>
          <Tooltip
            content={({ active, payload }) =>
              active && payload?.length ? (
                <div className="rounded-xl border border-slate-700 bg-[#101827] px-3 py-2 text-xs text-[#F5F7FA] shadow-xl">
                  <span className="font-semibold">{payload[0].name}:</span> {payload[0].value}
                </div>
              ) : null
            }
          />
          <Legend
            verticalAlign="bottom"
            iconType="circle"
            wrapperStyle={{ fontSize: '12px', color: '#94A3B8' }}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
