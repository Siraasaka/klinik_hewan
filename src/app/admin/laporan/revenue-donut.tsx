"use client";

import dynamic from "next/dynamic";

export type RevenueDonutSlice = {
  name: string;
  value: number;
  share: number;
  /** Nilai siap tampil: rupiah atau jumlah item. */
  display: string;
};

export const DONUT_COLORS = [
  "var(--color-chart-1)",
  "var(--color-chart-2)",
  "var(--color-chart-3)",
  "var(--color-chart-4)",
  "var(--color-chart-5)",
  "var(--color-muted-foreground)",
] as const;

// Donut memakai recharts; dimuat terpisah agar tidak menahan muat halaman.
const RevenueDonutImpl = dynamic(() => import("./revenue-donut-impl"), {
  ssr: false,
  loading: () => (
    <div
      className="mx-auto h-44 w-44 animate-pulse rounded-full bg-muted"
      aria-hidden="true"
      data-donut-skeleton
    />
  ),
});

export function RevenueDonut({
  data,
  label,
  center,
}: {
  data: RevenueDonutSlice[];
  label: string;
  center: { label: string; value: string };
}) {
  return (
    <div className="w-full" data-donut-segments={data.length}>
      <div className="relative h-48 w-full" role="img" aria-label={label}>
        <RevenueDonutImpl data={data} center={center} />
      </div>
      <ul className="mt-1 w-full">
        {data.map((slice, index) => (
          <li
            key={slice.name}
            className="flex items-center gap-2 border-t py-1.5 text-xs first:border-t-0"
          >
            <span
              className="size-2.5 flex-none rounded-[3px]"
              style={{ background: DONUT_COLORS[index % DONUT_COLORS.length] }}
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1 truncate">{slice.name}</span>
            <span className="tabular font-semibold">{slice.display}</span>
            <span className="text-muted-foreground w-9 text-right tabular">
              {slice.share}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
