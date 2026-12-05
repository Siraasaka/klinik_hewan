"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { DONUT_COLORS, type RevenueDonutSlice } from "./revenue-donut";

/** Isi donut recharts; dibungkus `revenue-donut.tsx` dengan dynamic import. */
export default function RevenueDonutImpl({
  data,
  center,
}: {
  data: RevenueDonutSlice[];
  center: { label: string; value: string };
}) {
  return (
    <div className="relative h-full w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            innerRadius="60%"
            outerRadius="84%"
            paddingAngle={2}
            cornerRadius={3}
            stroke="none"
            isAnimationActive={false}
          >
            {data.map((slice, index) => (
              <Cell
                key={slice.name}
                fill={DONUT_COLORS[index % DONUT_COLORS.length]}
              />
            ))}
          </Pie>
          <Tooltip
            content={({ active, payload }) => {
              const slice = payload?.[0]?.payload as RevenueDonutSlice | undefined;
              if (!active || !slice) return null;
              return (
                <div className="bg-popover text-popover-foreground max-w-52 rounded-lg border px-3 py-2 text-xs shadow-md">
                  <p className="truncate font-medium">{slice.name}</p>
                  <p className="text-muted-foreground tabular">
                    {slice.display} · {slice.share}%
                  </p>
                </div>
              );
            }}
          />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 grid place-items-center">
        <div className="text-center">
          <p className="font-heading text-xl font-semibold tabular">{center.value}</p>
          <p className="text-muted-foreground text-[10px] tracking-wide uppercase">
            {center.label}
          </p>
        </div>
      </div>
    </div>
  );
}
