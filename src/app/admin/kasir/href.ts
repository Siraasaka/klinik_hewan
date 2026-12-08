import type { PeriodGranularity } from "@/lib/domain/scheduling";

/**
 * URL kasir dari state filter. `period` + `value` selalu ditulis supaya filter
 * bulanan/tahunan tidak hilang saat pindah halaman, Back, atau tautan dibagikan.
 */
export function kasirHref({
  q = "",
  period = "day",
  value,
  page,
  tab,
}: {
  q?: string;
  period?: PeriodGranularity;
  value?: string;
  page?: number;
  tab?: string;
}): string {
  const params = new URLSearchParams();
  const search = q.trim();
  if (search) params.set("q", search);
  params.set("period", period);
  if (value) params.set("value", value);
  if (tab) params.set("tab", tab);
  if (page && page > 1) params.set("page", String(page));
  return `/admin/kasir?${params.toString()}`;
}
