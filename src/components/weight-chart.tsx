"use client";

import dynamic from "next/dynamic";
import { cn } from "@/lib/utils";

export type WeightPoint = { at: string; kg: number; by: string };

const WeightChartImpl = dynamic(() => import("./weight-chart-impl"), {
  ssr: false,
  loading: () => (
    <div
      className="bg-muted h-full w-full animate-pulse rounded-lg"
      aria-hidden="true"
      data-chart-skeleton
    />
  ),
});

export function WeightChart({
  points,
  label,
  className,
}: {
  points: WeightPoint[];
  label: string;
  className?: string;
}) {
  return (
    <div className={cn("w-full", className)} role="img" aria-label={label}>
      <WeightChartImpl points={points} />
    </div>
  );
}
