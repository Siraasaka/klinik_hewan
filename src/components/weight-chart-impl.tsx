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
import type { WeightPoint } from "./weight-chart";

const shortDate = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  timeZone: "Asia/Jakarta",
});
const fullDate = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeZone: "Asia/Jakarta",
});
const time = new Intl.DateTimeFormat("id-ID", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "Asia/Jakarta",
});
const oneDecimal = (value: number) =>
  value.toLocaleString("id-ID", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
const twoDecimals = (value: number) =>
  value.toLocaleString("id-ID", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

/** Sumbu Y dengan langkah bulat (0,2 / 0,5 / 1 kg) supaya label rapi. */
function niceScale(min: number, max: number) {
  const span = Math.max(max - min, 0.1);
  const rawStep = span / 3;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const step =
    [1, 2, 5, 10]
      .map((multiple) => multiple * magnitude)
      .find((candidate) => candidate >= rawStep - 1e-9) ?? rawStep;
  const low = Math.floor((min - span * 0.15) / step) * step;
  const high = Math.ceil((max + span * 0.15) / step) * step;
  const count = Math.round((high - low) / step);
  const ticks = Array.from({ length: count + 1 }, (_, index) =>
    Number((low + index * step).toFixed(2)),
  );
  return { low: Number(low.toFixed(2)), high: Number(high.toFixed(2)), ticks };
}

/** Isi grafik recharts; dibungkus `weight-chart.tsx` dengan dynamic import. */
export default function WeightChartImpl({ points }: { points: WeightPoint[] }) {
  const values = points.map((point) => point.kg);
  const { low, high, ticks } = niceScale(
    Math.min(...values),
    Math.max(...values),
  );
  const data = points.map((point) => ({
    ...point,
    label: shortDate.format(new Date(point.at)),
  }));

  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="weight-fill" x1="0" y1="0" x2="0" y2="1">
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
          minTickGap={24}
        />
        <YAxis
          domain={[low, high]}
          ticks={ticks}
          tick={{ fontSize: 10.5 }}
          tickFormatter={oneDecimal}
          tickLine={false}
          axisLine={false}
          width={34}
        />
        <Tooltip
          cursor={{ stroke: "var(--color-primary)", strokeDasharray: "3 4", strokeOpacity: 0.5 }}
          content={({ active, payload }) => {
            const row = payload?.[0]?.payload as
              | (WeightPoint & { label: string })
              | undefined;
            if (!active || !row) return null;
            return (
              <div className="bg-popover text-popover-foreground rounded-lg border px-3 py-2 text-xs shadow-md">
                <p className="font-heading tabular text-sm font-semibold">
                  {twoDecimals(row.kg)} kg
                </p>
                <p className="text-muted-foreground tabular">
                  {fullDate.format(new Date(row.at))} ·{" "}
                  {time.format(new Date(row.at))}
                </p>
                <p className="text-muted-foreground">{row.by}</p>
              </div>
            );
          }}
        />
        <Area
          type="monotone"
          dataKey="kg"
          name="Berat"
          stroke="var(--color-primary)"
          strokeWidth={2.4}
          fill="url(#weight-fill)"
          dot={{
            r: 3,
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
