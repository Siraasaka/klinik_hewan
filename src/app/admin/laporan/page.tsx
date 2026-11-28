import { connection } from "next/server";
import { Search, ShieldAlert, TrendingUp } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireStaff } from "@/lib/auth/session";
import { writeAudit } from "@/lib/auth/audit";
import { getRevenueReport, listRevenueFilters } from "@/lib/db/billing";
import { canViewRevenueReport, assertRevenueReportDate, assertRevenueReportMonth } from "@/lib/domain/revenue-report";
import { formatRupiah } from "@/lib/domain/money";
import { todayWib } from "@/lib/domain/scheduling";
import { PAYMENT_METHOD_LABEL, type PaymentMethod } from "@/lib/domain/billing";
import { Button } from "@/components/ui/button";
import { RevenueChart } from "./revenue-chart";

export const instant = false;

function validDate(value: string | undefined): string {
  try { return assertRevenueReportDate(value ?? todayWib()); } catch { return todayWib(); }
}

function validMonth(value: string | undefined): string {
  try { return assertRevenueReportMonth(value ?? todayWib().slice(0, 7)); } catch { return todayWib().slice(0, 7); }
}

function NoAccessNotice() {
  return <Card className="border-warning/40 bg-warning/5"><CardContent className="space-y-2 py-10 text-center"><ShieldAlert className="mx-auto size-10 text-warning" aria-hidden="true" /><p className="font-medium">Akses terbatas</p><p className="text-muted-foreground text-sm">Laporan pendapatan hanya dapat dibuka oleh owner dan admin.</p></CardContent></Card>;
}

function csvValue(value: string | number): string { return `"${String(value).replaceAll('"', '""')}"`; }

function monthDays(month: string): string[] {
  const [year, monthNumber] = month.split("-").map(Number);
  const count = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return Array.from({ length: count }, (_, index) => `${month}-${String(index + 1).padStart(2, "0")}`);
}

export default async function RevenueReportPage({ searchParams }: { searchParams: Promise<{ date?: string; month?: string; mode?: string; service?: string; doctor?: string }> }) {
  await connection();
  const staff = await requireStaff();
  if (!canViewRevenueReport(staff.role)) return <div className="mx-auto w-full max-w-3xl space-y-6"><h2 className="font-heading text-2xl font-semibold">Laporan pendapatan</h2><NoAccessNotice /></div>;

  const params = await searchParams;
  const mode = params.mode === "month" ? "month" : "day";
  const date = validDate(params.date);
  const month = validMonth(params.month);
  const from = mode === "month" ? `${month}-01` : date;
  const [year, monthNumber] = month.split("-").map(Number);
  const to = mode === "month" ? new Date(Date.UTC(year, monthNumber, 0)).toISOString().slice(0, 10) : date;
  const [{ services, doctors }, report] = await Promise.all([
    listRevenueFilters(),
    getRevenueReport({ from, to, serviceId: params.service || undefined, doctorId: params.doctor || undefined, groupBy: "day" }),
  ]);
  await writeAudit({ actorId: staff.id, actorRole: staff.role, action: "report.revenue.view", entityType: "payments", after: { from, to: report.to, payment_count: report.payments.length, total: report.total, service_id: params.service || null, doctor_id: params.doctor || null, mode } });

  const csv = [
    ["Tanggal WIB", "Waktu WIB", "Invoice", "Metode", "Nominal"].map(csvValue).join(","),
    ...report.payments.map((payment) => [new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date(payment.paid_at)), new Intl.DateTimeFormat("id-ID", { timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(payment.paid_at)), payment.invoice_number, PAYMENT_METHOD_LABEL[payment.method as PaymentMethod] ?? payment.method, payment.amount].map(csvValue).join(",")),
  ].join("\n");
  const serviceNames = new Map(services.map((service) => [service.id, service.name]));
  const doctorNames = new Map(doctors.map((doctor) => [doctor.id, doctor.full_name]));
  const serviceTotals = new Map<string, number>();
  const doctorTotals = new Map<string, number>();
  for (const payment of report.payments) {
    if (payment.service_id) serviceTotals.set(payment.service_id, (serviceTotals.get(payment.service_id) ?? 0) + payment.amount);
    if (payment.doctor_id) doctorTotals.set(payment.doctor_id, (doctorTotals.get(payment.doctor_id) ?? 0) + payment.amount);
  }
  const chartDays = mode === "month" ? monthDays(month).map((period) => ({ period, total: report.byPeriod.find((item) => item.period === period)?.total ?? 0 })) : [];
  const average = report.payments.length ? Math.round(report.total / report.payments.length) : 0;

  return <div className="mx-auto w-full max-w-6xl space-y-6">
    <div className="flex flex-wrap items-end justify-between gap-4 print:hidden"><div><p className="text-muted-foreground text-xs font-medium uppercase tracking-[0.16em]">Insight keuangan</p><h2 className="font-heading mt-1 text-2xl font-semibold">Laporan pendapatan</h2><p className="text-muted-foreground mt-1">Pembayaran confirmed berdasarkan waktu WIB.</p></div><div className="flex gap-2"><a download={`laporan-pendapatan-${mode === "month" ? month : date}.csv`} href={`data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`} className="border-input inline-flex h-9 items-center rounded-lg border px-3 text-sm font-medium hover:bg-muted">Ekspor CSV</a><a href={`/api/admin/laporan/pendapatan.pdf?mode=${mode}&date=${date}&month=${month}${params.service ? `&service=${encodeURIComponent(params.service)}` : ""}${params.doctor ? `&doctor=${encodeURIComponent(params.doctor)}` : ""}`} className="bg-primary text-primary-foreground inline-flex h-9 items-center rounded-lg px-3 text-sm font-medium hover:opacity-90">Unduh PDF</a></div></div>
    <form className="rounded-xl border bg-card p-4 print:hidden" action="/admin/laporan"><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[auto_auto_auto_1fr_1fr_auto] lg:items-end"><label className="space-y-1 text-xs"><span className="text-muted-foreground block font-medium">Tampilan</span><select name="mode" defaultValue={mode} className="border-input h-9 w-full rounded-lg border bg-transparent px-2.5 text-sm"><option value="day">Harian</option><option value="month">Bulanan</option></select></label><label className="space-y-1 text-xs"><span className="text-muted-foreground block font-medium">Tanggal</span><input type="date" name="date" defaultValue={date} className="border-input h-9 w-full rounded-lg border bg-transparent px-2.5 text-sm" /></label><label className="space-y-1 text-xs"><span className="text-muted-foreground block font-medium">Bulan</span><input type="month" name="month" defaultValue={month} className="border-input h-9 w-full rounded-lg border bg-transparent px-2.5 text-sm" /></label><label className="space-y-1 text-xs"><span className="text-muted-foreground block font-medium">Layanan</span><select name="service" defaultValue={params.service ?? ""} className="border-input h-9 w-full rounded-lg border bg-transparent px-2.5 text-sm"><option value="">Semua layanan</option>{services.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}</select></label><label className="space-y-1 text-xs"><span className="text-muted-foreground block font-medium">Dokter</span><select name="doctor" defaultValue={params.doctor ?? ""} className="border-input h-9 w-full rounded-lg border bg-transparent px-2.5 text-sm"><option value="">Semua dokter</option>{doctors.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.full_name}</option>)}</select></label><Button type="submit" size="sm"><Search className="size-3.5" />Tampilkan</Button></div></form>
    <div className="hidden print:block"><h1 className="font-heading text-2xl font-semibold">Laporan pendapatan</h1><p>{mode === "month" ? `Bulan ${month}` : `Tanggal ${date}`} · Pembayaran confirmed</p></div>
    <div className="grid gap-4 sm:grid-cols-3"><Card><CardContent className="pt-5"><p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">Pendapatan</p><p className="font-heading mt-2 text-2xl font-semibold tabular-nums">{formatRupiah(report.total)}</p><p className="text-muted-foreground mt-1 text-xs">Confirmed · WIB</p></CardContent></Card><Card><CardContent className="pt-5"><p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">Transaksi</p><p className="font-heading mt-2 text-2xl font-semibold tabular-nums">{report.payments.length}</p><p className="text-muted-foreground mt-1 text-xs">Pembayaran berhasil</p></CardContent></Card><Card><CardContent className="pt-5"><p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">Rata-rata</p><p className="font-heading mt-2 text-2xl font-semibold tabular-nums">{formatRupiah(average)}</p><p className="text-muted-foreground mt-1 text-xs">Per transaksi</p></CardContent></Card></div>
    {mode === "month" && <Card><CardHeader><div className="flex items-start justify-between gap-4"><div><CardTitle className="text-base">Tren pendapatan harian</CardTitle><CardDescription>Setiap hari tetap ditampilkan agar jeda transaksi terbaca jelas.</CardDescription></div><span className="bg-accent text-accent-foreground grid size-9 place-items-center rounded-lg"><TrendingUp className="size-4" /></span></div></CardHeader><CardContent><div className="overflow-x-auto pb-2"><RevenueChart data={chartDays} label={`Grafik pendapatan harian bulan ${month}`} /></div><p className="text-muted-foreground mt-3 text-xs">Arahkan kursor ke batang untuk melihat nominal. Data detail tetap tersedia di tabel.</p></CardContent></Card>}
    <div className="grid gap-6 lg:grid-cols-2"><Card><CardHeader><CardTitle className="text-base">Pendapatan per layanan</CardTitle><CardDescription>Berbasis layanan pada kunjungan invoice.</CardDescription></CardHeader><CardContent>{serviceTotals.size === 0 ? <p className="text-muted-foreground text-sm">Belum ada layanan pada hasil ini.</p> : <div className="space-y-3">{[...serviceTotals].sort(([, a], [, b]) => b - a).map(([id, total]) => <div key={id} className="flex items-center justify-between gap-4 border-b pb-2 last:border-0"><span className="truncate text-sm">{serviceNames.get(id) ?? "Layanan lainnya"}</span><span className="tabular-nums text-sm font-semibold">{formatRupiah(total)}</span></div>)}</div>}</CardContent></Card><Card><CardHeader><CardTitle className="text-base">Pendapatan per dokter</CardTitle><CardDescription>Berbasis dokter pada kunjungan invoice.</CardDescription></CardHeader><CardContent>{doctorTotals.size === 0 ? <p className="text-muted-foreground text-sm">Belum ada dokter pada hasil ini.</p> : <div className="space-y-3">{[...doctorTotals].sort(([, a], [, b]) => b - a).map(([id, total]) => <div key={id} className="flex items-center justify-between gap-4 border-b pb-2 last:border-0"><span className="truncate text-sm">{doctorNames.get(id) ?? "Dokter lainnya"}</span><span className="tabular-nums text-sm font-semibold">{formatRupiah(total)}</span></div>)}</div>}</CardContent></Card></div>
    <Card><CardHeader><CardTitle className="text-base">Rincian pembayaran</CardTitle><CardDescription>Nominal berasal dari payments.amount, tanpa float.</CardDescription></CardHeader><CardContent>{report.payments.length === 0 ? <p className="text-muted-foreground py-6 text-center text-sm">Belum ada pembayaran confirmed pada rentang ini.</p> : <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Rincian pembayaran"><table className="w-full text-sm"><caption className="sr-only">Rincian pembayaran confirmed</caption><thead><tr className="text-muted-foreground border-b text-left"><th className="pb-2 pr-4">Waktu WIB</th><th className="pb-2 pr-4">Invoice</th><th className="pb-2 pr-4">Metode</th><th className="pb-2 text-right">Nominal</th></tr></thead><tbody>{report.payments.map((payment) => <tr key={payment.payment_id} className="border-t"><td className="py-3 pr-4 tabular-nums">{new Intl.DateTimeFormat("id-ID", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(payment.paid_at))}</td><td className="py-3 pr-4 font-medium tabular-nums">{payment.invoice_number}</td><td className="py-3 pr-4">{PAYMENT_METHOD_LABEL[payment.method as PaymentMethod] ?? payment.method}</td><td className="py-3 text-right tabular-nums">{formatRupiah(payment.amount)}</td></tr>)}</tbody></table></div>}</CardContent></Card>
  </div>;
}
