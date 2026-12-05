"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatRupiah, formatRupiahCompact } from "@/lib/domain/money";
import type { RevenueTrendPoint } from "@/lib/domain/revenue-view";

/** Isi grafik recharts; dibungkus `revenue-chart.tsx` dengan dynamic import. */
export default function RevenueChartImpl({ data }: { data: RevenueTrendPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="revenue-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-primary)" stopOpacity={0.28} />
            <stop offset="100%" stopColor="var(--color-primary)" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 5" vertical={false} className="stroke-border" />
        <XAxis
          dataKey="label"
          tick={{ fontSize: 10.5 }}
          tickLine={false}
          axisLine={false}
          interval="preserveStartEnd"
          minTickGap={22}
        />
        <YAxis
          tick={{ fontSize: 10.5 }}
          tickFormatter={(value: number) => formatRupiahCompact(value)}
          tickLine={false}
          axisLine={false}
          width={64}
        />
        <Tooltip
          cursor={{ stroke: "var(--color-primary)", strokeDasharray: "3 4", strokeOpacity: 0.5 }}
          content={({ active, payload }) => {
            const row = payload?.[0]?.payload as RevenueTrendPoint | undefined;
            if (!active || !row) return null;
            return (
              <div className="bg-popover text-popover-foreground rounded-lg border px-3 py-2 text-xs shadow-md">
                <p className="font-heading tabular text-sm font-semibold">
                  {formatRupiah(row.total)}
                </p>
                <p className="text-muted-foreground tabular">
                  {row.title} · {row.count} transaksi
                </p>
              </div>
            );
          }}
        />
        <Area
          type="monotone"
          dataKey="total"
          name="Pendapatan"
          stroke="var(--color-primary)"
          strokeWidth={2.4}
          fill="url(#revenue-fill)"
          dot={{
            r: 2.6,
            fill: "var(--color-card)",
            stroke: "var(--color-primary)",
            strokeWidth: 2,
          }}
          activeDot={{ r: 5 }}
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
