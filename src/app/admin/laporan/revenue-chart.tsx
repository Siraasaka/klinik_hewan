"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatRupiah } from "@/lib/domain/money";

export type RevenueChartPoint = { period: string; total: number };

export function RevenueChart({ data, label }: { data: RevenueChartPoint[]; label: string }) {
  return (
    <div className="h-72 w-full min-w-[620px]" role="img" aria-label={label} data-chart-points={data.length}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 8, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border" />
          <XAxis dataKey="period" tick={{ fontSize: 11 }} tickFormatter={(value: string) => value.slice(-2)} tickLine={false} axisLine={false} interval={4} />
          <YAxis tick={{ fontSize: 11 }} tickFormatter={(value: number) => value === 0 ? "0" : `${Math.round(value / 1000)}k`} tickLine={false} axisLine={false} width={42} />
          <Tooltip cursor={{ fill: "var(--muted)" }} formatter={(value) => formatRupiah(Number(value))} labelFormatter={(value) => `Tanggal ${value}`} />
          <Bar dataKey="total" name="Pendapatan" fill="var(--color-primary)" radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
