import type { PeriodGranularity } from "@/lib/domain/scheduling";

export type LaporanQuery = {
  mode: PeriodGranularity;
  value: string;
  q?: string;
  service?: string;
  doctor?: string;
};

/**
 * URL laporan dari state filter. `mode` + satu parameter periode selalu ditulis
 * supaya tautan bisa dibagikan dan Back/Forward tidak kehilangan periode.
 */
function periodParams(mode: PeriodGranularity, value: string): URLSearchParams {
  const params = new URLSearchParams();
  params.set("mode", mode);
  params.set(mode === "day" ? "date" : mode === "month" ? "month" : "year", value);
  return params;
}

function appendFilters(params: URLSearchParams, query: LaporanQuery): void {
  const search = (query.q ?? "").trim();
  if (search) params.set("q", search);
  if (query.service) params.set("service", query.service);
  if (query.doctor) params.set("doctor", query.doctor);
}

export function laporanHref(query: LaporanQuery): string {
  const params = periodParams(query.mode, query.value);
  appendFilters(params, query);
  return `/admin/laporan?${params.toString()}`;
}

export function laporanExportHref(kind: "csv" | "pdf", query: LaporanQuery): string {
  const params = periodParams(query.mode, query.value);
  appendFilters(params, query);
  return `/api/admin/laporan/pendapatan.${kind}?${params.toString()}`;
}
