import { PAYMENT_METHOD_LABEL, type PaymentMethod } from "./billing";
import {
  assertRevenueReportDate,
  assertRevenueReportMonth,
  assertRevenueReportYear,
  sumRevenue,
} from "./revenue-report";
import { fitPeriodValue, todayWib, wibDate, type PeriodGranularity } from "./scheduling";

/**
 * Bentuk data laporan pendapatan yang dipakai halaman, CSV, dan PDF.
 * Semua agregasi dilakukan di sini supaya ketiganya menampilkan angka yang sama.
 * Tanpa I/O.
 */

const MONTH_LONG = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

/** Maksimal potongan donut: lima nama teratas + "Lainnya". */
export const REVENUE_SLICE_LIMIT = 6;

export type RevenueDrug = { name: string; quantity: number };

export type RevenuePaymentInput = {
  payment_id: string;
  invoice_id: string;
  invoice_number: string;
  service_id: string | null;
  doctor_id: string | null;
  amount: number;
  method: string;
  paid_at: string;
  drugs: RevenueDrug[];
};

export type RevenuePayment = RevenuePaymentInput & {
  service_name: string | null;
  doctor_name: string | null;
};

export type RevenueTrendPoint = {
  period: string;
  label: string;
  title: string;
  total: number;
  count: number;
};

export type RevenueServiceSlice = { name: string; total: number; share: number };
export type RevenueDrugSlice = { name: string; quantity: number; share: number };

export type RevenueView = {
  mode: PeriodGranularity;
  value: string;
  from: string;
  to: string;
  payments: RevenuePayment[];
  total: number;
  count: number;
  average: number;
  trend: RevenueTrendPoint[];
  services: RevenueServiceSlice[];
  drugs: RevenueDrugSlice[];
  hasRemovableFilters: boolean;
};

export type RevenueViewInput = {
  mode: PeriodGranularity;
  value: string;
  from: string;
  to: string;
  query?: string;
  serviceId?: string;
  doctorId?: string;
  payments: RevenuePaymentInput[];
  services: Array<{ id: string; name: string }>;
  doctors: Array<{ id: string; full_name: string }>;
};

/**
 * Parameter URL laporan → periode yang selalu valid. Default bulanan; nilai
 * rusak jatuh ke periode berjalan.
 */
export function resolveRevenuePeriod(
  params: { mode?: string; date?: string; month?: string; year?: string },
  today: string = todayWib(),
): { mode: PeriodGranularity; value: string } {
  const mode: PeriodGranularity =
    params.mode === "day" || params.mode === "year" ? params.mode : "month";
  const fallback =
    mode === "day" ? today : mode === "month" ? today.slice(0, 7) : today.slice(0, 4);
  const raw = mode === "day" ? params.date : mode === "month" ? params.month : params.year;
  const candidate = fitPeriodValue(mode, raw ?? fallback);

  try {
    if (mode === "day") assertRevenueReportDate(candidate);
    else if (mode === "month") assertRevenueReportMonth(candidate);
    else assertRevenueReportYear(candidate);
    return { mode, value: candidate };
  } catch {
    return { mode, value: fallback };
  }
}

export function revenuePeriodLabel(mode: PeriodGranularity, value: string): string {
  if (mode === "year") return `Tahun ${value}`;
  if (mode === "month") {
    const [year, month] = value.split("-").map(Number);
    return `${MONTH_LONG[month - 1]} ${year}`;
  }
  const [year, month, day] = value.split("-").map(Number);
  return `${day} ${MONTH_LONG[month - 1]} ${year}`;
}

/** Lima nama teratas + "Lainnya" agar donut tetap terbaca. */
export function topSlices(
  totals: ReadonlyMap<string, number>,
  limit: number = REVENUE_SLICE_LIMIT,
): Array<{ name: string; value: number }> {
  const sorted = [...totals]
    .filter(([, value]) => value > 0)
    .sort(([nameA, a], [nameB, b]) => b - a || nameA.localeCompare(nameB));
  if (sorted.length <= limit) {
    return sorted.map(([name, value]) => ({ name, value }));
  }
  const head = sorted.slice(0, limit - 1).map(([name, value]) => ({ name, value }));
  const rest = sorted.slice(limit - 1).reduce((sum, [, value]) => sum + value, 0);
  return [...head, { name: "Lainnya", value: rest }];
}

function matchesSearch(payment: RevenuePayment, needle: string): boolean {
  if (!needle) return true;
  const method = PAYMENT_METHOD_LABEL[payment.method as PaymentMethod] ?? payment.method;
  return [
    payment.invoice_number,
    payment.service_name,
    payment.doctor_name,
    payment.method,
    method,
    ...payment.drugs.map((drug) => drug.name),
  ].some((field) => field?.toLowerCase().includes(needle));
}

function buildTrend(
  mode: PeriodGranularity,
  value: string,
  payments: readonly RevenuePayment[],
): RevenueTrendPoint[] {
  if (mode === "day") return [];

  const buckets = new Map<string, { total: number; count: number }>();
  for (const payment of payments) {
    const date = wibDate(payment.paid_at);
    const key = mode === "month" ? date : date.slice(0, 7);
    const bucket = buckets.get(key) ?? { total: 0, count: 0 };
    bucket.total += payment.amount;
    bucket.count += 1;
    buckets.set(key, bucket);
  }

  if (mode === "month") {
    const [year, month] = value.split("-").map(Number);
    const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return Array.from({ length: days }, (_, index) => {
      const day = index + 1;
      const period = `${value}-${String(day).padStart(2, "0")}`;
      const bucket = buckets.get(period);
      return {
        period,
        label: String(day),
        title: `${day} ${MONTH_LONG[month - 1]} ${year}`,
        total: bucket?.total ?? 0,
        count: bucket?.count ?? 0,
      };
    });
  }

  return Array.from({ length: 12 }, (_, index) => {
    const period = `${value}-${String(index + 1).padStart(2, "0")}`;
    const bucket = buckets.get(period);
    return {
      period,
      label: MONTH_SHORT[index],
      title: `${MONTH_LONG[index]} ${value}`,
      total: bucket?.total ?? 0,
      count: bucket?.count ?? 0,
    };
  });
}

export function buildRevenueView(input: RevenueViewInput): RevenueView {
  const serviceNames = new Map(input.services.map((service) => [service.id, service.name]));
  const doctorNames = new Map(input.doctors.map((doctor) => [doctor.id, doctor.full_name]));
  const needle = (input.query ?? "").trim().toLowerCase();

  const withNames: RevenuePayment[] = input.payments.map((payment) => ({
    ...payment,
    service_name: payment.service_id ? serviceNames.get(payment.service_id) ?? null : null,
    doctor_name: payment.doctor_id ? doctorNames.get(payment.doctor_id) ?? null : null,
  }));
  const payments = needle
    ? withNames.filter((payment) => matchesSearch(payment, needle))
    : withNames;

  const total = sumRevenue(payments.map((payment) => payment.amount));
  const count = payments.length;
  const average = count ? Math.round(total / count) : 0;

  const serviceTotals = new Map<string, number>();
  const drugTotals = new Map<string, number>();
  const countedInvoices = new Set<string>();
  for (const payment of payments) {
    const serviceName = payment.service_id
      ? payment.service_name ?? "Layanan lainnya"
      : "Tanpa layanan";
    serviceTotals.set(serviceName, (serviceTotals.get(serviceName) ?? 0) + payment.amount);
    // Satu invoice bisa dibayar bertahap; obat dihitung sekali per invoice.
    if (countedInvoices.has(payment.invoice_id)) continue;
    countedInvoices.add(payment.invoice_id);
    for (const drug of payment.drugs) {
      drugTotals.set(drug.name, (drugTotals.get(drug.name) ?? 0) + drug.quantity);
    }
  }

  const drugTotal = [...drugTotals.values()].reduce((sum, quantity) => sum + quantity, 0);
  return {
    mode: input.mode,
    value: input.value,
    from: input.from,
    to: input.to,
    payments,
    total,
    count,
    average,
    trend: buildTrend(input.mode, input.value, payments),
    services: topSlices(serviceTotals).map((slice) => ({
      name: slice.name,
      total: slice.value,
      share: total ? Math.round((slice.value / total) * 100) : 0,
    })),
    drugs: topSlices(drugTotals).map((slice) => ({
      name: slice.name,
      quantity: slice.value,
      share: drugTotal ? Math.round((slice.value / drugTotal) * 100) : 0,
    })),
    hasRemovableFilters: Boolean(needle || input.serviceId || input.doctorId),
  };
}
