import { addDays, periodRange, type PeriodGranularity } from "@/lib/domain/scheduling";
import { buildRevenueView, type RevenueView } from "@/lib/domain/revenue-view";
import { getRevenueReport, listRevenueFilters } from "./billing";

/**
 * Satu pintu data laporan pendapatan: halaman, CSV, dan PDF memakai loader ini
 * supaya filter, pencarian, dan totalnya identik.
 */

export type RevenueReportData = {
  view: RevenueView;
  services: Array<{ id: string; name: string }>;
  doctors: Array<{ id: string; full_name: string }>;
};

export async function getRevenueView(input: {
  mode: PeriodGranularity;
  value: string;
  query?: string;
  serviceId?: string;
  doctorId?: string;
}): Promise<RevenueReportData> {
  const range = periodRange(input.mode, input.value);
  const from = range.from.slice(0, 10);
  const to = addDays(range.to.slice(0, 10), -1);

  const [report, filters] = await Promise.all([
    getRevenueReport({
      from,
      to,
      serviceId: input.serviceId,
      doctorId: input.doctorId,
    }),
    listRevenueFilters(),
  ]);

  const view = buildRevenueView({
    mode: input.mode,
    value: input.value,
    from,
    to,
    query: input.query,
    serviceId: input.serviceId,
    doctorId: input.doctorId,
    payments: report.payments,
    services: filters.services,
    doctors: filters.doctors,
  });

  return { view, ...filters };
}
