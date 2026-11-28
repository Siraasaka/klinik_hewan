"use client";

import dynamic from "next/dynamic";

export type RevenueChartPoint = { period: string; total: number };

// recharts (±410 KB) hanya dipakai mode bulanan. Dimuat lewat chunk terpisah
// saat komponen dirender; skeleton menjaga tinggi kotak tetap h-72 (tanpa CLS).
const RevenueChartImpl = dynamic(() => import("./revenue-chart-impl"), {
  ssr: false,
  loading: () => (
    <div
      className="h-72 w-full animate-pulse rounded-lg bg-muted"
      aria-hidden="true"
      data-chart-skeleton
    />
  ),
});

export function RevenueChart({ data, label }: { data: RevenueChartPoint[]; label: string }) {
  return (
    <div className="h-72 w-full min-w-[620px]" role="img" aria-label={label} data-chart-points={data.length}>
      <RevenueChartImpl data={data} />
    </div>
  );
}
