"use client";

import dynamic from "next/dynamic";
import type { RevenueTrendPoint } from "@/lib/domain/revenue-view";

// recharts (±410 KB) hanya dimuat saat grafik dirender. Skeleton menjaga
// tinggi kotak tetap h-72 supaya tidak ada layout shift.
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

export function RevenueChart({
  data,
  label,
}: {
  data: RevenueTrendPoint[];
  label: string;
}) {
  return (
    <div
      className="h-72 w-full min-w-[560px]"
      role="img"
      aria-label={label}
      data-chart-points={data.length}
    >
      <RevenueChartImpl data={data} />
    </div>
  );
}
