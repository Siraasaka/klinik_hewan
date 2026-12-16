import { connection } from "next/server";
import { ChartPie, Pill, ShieldAlert, TrendingUp } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireStaff } from "@/lib/auth/session";
import { writeAudit } from "@/lib/auth/audit";
import { getRevenueView } from "@/lib/db/revenue";
import { canViewRevenueReport } from "@/lib/domain/revenue-report";
import { formatRupiah, formatRupiahCompact } from "@/lib/domain/money";
import {
  resolveRevenuePeriod,
  revenuePeriodLabel,
} from "@/lib/domain/revenue-view";
import { PAYMENT_METHOD_LABEL, type PaymentMethod } from "@/lib/domain/billing";
import { laporanExportHref } from "./href";
import { RevenueChart } from "./revenue-chart";
import { RevenueDonut } from "./revenue-donut";
import { LaporanToolbar } from "./toolbar";

export const instant = false;

const WAKTU = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

function NoAccessNotice() {
  return (
    <Card className="border-warning/40 bg-warning/5">
      <CardContent className="space-y-2 py-10 text-center">
        <ShieldAlert className="text-warning mx-auto size-10" aria-hidden="true" />
        <p className="font-medium">Akses terbatas</p>
        <p className="text-muted-foreground text-sm">
          Laporan pendapatan hanya dapat dibuka oleh owner dan admin.
        </p>
      </CardContent>
    </Card>
  );
}

export default async function RevenueReportPage({
  searchParams,
}: {
  searchParams: Promise<{
    date?: string;
    month?: string;
    year?: string;
    mode?: string;
    q?: string;
    service?: string;
    doctor?: string;
  }>;
}) {
  await connection();
  const staff = await requireStaff();
  if (!canViewRevenueReport(staff.role)) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-6">
        <h2 className="font-heading text-2xl font-semibold">Laporan pendapatan</h2>
        <NoAccessNotice />
      </div>
    );
  }

  const params = await searchParams;
  const { mode, value } = resolveRevenuePeriod(params);
  const query = (params.q ?? "").trim();
  const serviceId = params.service ?? "";
  const doctorId = params.doctor ?? "";
  const { view, services, doctors } = await getRevenueView({
    mode,
    value,
    query,
    serviceId: serviceId || undefined,
    doctorId: doctorId || undefined,
  });

  await writeAudit({
    actorId: staff.id,
    actorRole: staff.role,
    action: "report.revenue.view",
    entityType: "payments",
    after: {
      from: view.from,
      to: view.to,
      mode,
      value,
      query: query || null,
      service_id: serviceId || null,
      doctor_id: doctorId || null,
      payment_count: view.count,
      total: view.total,
    },
  });

  const periodLabel = revenuePeriodLabel(mode, value);
  const exportQuery = { mode, value, q: query, service: serviceId, doctor: doctorId };
  const fileName = `laporan-pendapatan-${value}`;
  const totalDrugItems = view.drugs.reduce((sum, drug) => sum + drug.quantity, 0);
  const trendTitle = mode === "year" ? "Tren pendapatan bulanan" : "Tren pendapatan harian";
  const trendLabel = `Grafik pendapatan ${mode === "year" ? "bulanan" : "harian"} ${periodLabel}`;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div>
          <p className="text-muted-foreground text-xs font-medium tracking-[0.16em] uppercase">
            Insight keuangan
          </p>
          <h2 className="font-heading mt-1 text-2xl font-semibold">Laporan pendapatan</h2>
          <p className="text-muted-foreground mt-1">
            Pembayaran confirmed · {periodLabel} · WIB
          </p>
        </div>
        <div className="flex gap-2">
          <a
            download={`${fileName}.csv`}
            href={laporanExportHref("csv", exportQuery)}
            className="border-input inline-flex h-9 items-center rounded-lg border px-3 text-sm font-medium hover:bg-muted"
          >
            Ekspor CSV
          </a>
          <a
            href={laporanExportHref("pdf", exportQuery)}
            className="bg-primary text-primary-foreground inline-flex h-9 items-center rounded-lg px-3 text-sm font-medium hover:opacity-90"
          >
            Unduh PDF
          </a>
        </div>
      </div>

      <LaporanToolbar
        mode={mode}
        value={value}
        query={query}
        serviceId={serviceId}
        doctorId={doctorId}
        services={services}
        doctors={doctors}
      />

      <div className="hidden print:block">
        <h1 className="font-heading text-2xl font-semibold">Laporan pendapatan</h1>
        <p className="text-sm">
          {periodLabel} · Pembayaran confirmed · {view.count} transaksi
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="pt-5">
            <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
              Pendapatan · {periodLabel}
            </p>
            <p className="font-heading mt-2 text-2xl font-semibold tabular-nums">
              {formatRupiah(view.total)}
            </p>
            <p className="text-muted-foreground mt-1 text-xs">Confirmed · WIB</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
              Transaksi · {periodLabel}
            </p>
            <p className="font-heading mt-2 text-2xl font-semibold tabular-nums">
              {view.count}
            </p>
            <p className="text-muted-foreground mt-1 text-xs">Pembayaran berhasil</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
              Rata-rata · {periodLabel}
            </p>
            <p className="font-heading mt-2 text-2xl font-semibold tabular-nums">
              {formatRupiah(view.average)}
            </p>
            <p className="text-muted-foreground mt-1 text-xs">Per transaksi</p>
          </CardContent>
        </Card>
      </div>

      {mode !== "day" && (
        <Card>
          <CardHeader>
            <div className="flex items-start justify-between gap-4">
              <div>
                <CardTitle className="text-base">{trendTitle}</CardTitle>
                <CardDescription>
                  {mode === "year"
                    ? "Setiap bulan tetap ditampilkan agar pola tahunan terbaca."
                    : "Setiap hari tetap ditampilkan agar jeda transaksi terbaca jelas."}
                </CardDescription>
              </div>
              <span className="bg-accent text-accent-foreground grid size-9 place-items-center rounded-lg">
                <TrendingUp className="size-4" />
              </span>
            </div>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto pb-2">
              <RevenueChart data={view.trend} label={trendLabel} />
            </div>
            <p className="text-muted-foreground mt-3 text-xs">
              Arahkan kursor ke titik untuk melihat nominal. Data detail tetap tersedia di tabel.
            </p>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-start justify-between gap-4">
              <div>
                <CardTitle className="text-base">Pendapatan per layanan</CardTitle>
                <CardDescription>Porsi nominal pembayaran confirmed.</CardDescription>
              </div>
              <span className="bg-accent text-accent-foreground grid size-9 place-items-center rounded-lg">
                <ChartPie className="size-4" />
              </span>
            </div>
          </CardHeader>
          <CardContent>
            {view.services.length === 0 ? (
              <p className="text-muted-foreground py-14 text-center text-sm">
                Belum ada layanan pada hasil ini.
              </p>
            ) : (
              <RevenueDonut
                label={`Donut pendapatan per layanan ${periodLabel}`}
                center={{ label: "Total", value: formatRupiahCompact(view.total) }}
                data={view.services.map((service) => ({
                  name: service.name,
                  value: service.total,
                  share: service.share,
                  display: formatRupiah(service.total),
                }))}
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-start justify-between gap-4">
              <div>
                <CardTitle className="text-base">Pemakaian obat</CardTitle>
                <CardDescription>Jumlah item resep dari invoice pada periode ini.</CardDescription>
              </div>
              <span className="bg-accent text-accent-foreground grid size-9 place-items-center rounded-lg">
                <Pill className="size-4" />
              </span>
            </div>
          </CardHeader>
          <CardContent>
            {view.drugs.length === 0 ? (
              <p className="text-muted-foreground py-14 text-center text-sm">
                Belum ada obat pada hasil ini.
              </p>
            ) : (
              <RevenueDonut
                label={`Donut pemakaian obat ${periodLabel}`}
                center={{ label: "Item resep", value: `${totalDrugItems} item` }}
                data={view.drugs.map((drug) => ({
                  name: drug.name,
                  value: drug.quantity,
                  share: drug.share,
                  display: `${drug.quantity} item`,
                }))}
              />
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Rincian pembayaran</CardTitle>
          <CardDescription>
            Nominal berasal dari payments.amount, tanpa float.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {view.payments.length === 0 ? (
            <p className="text-muted-foreground py-6 text-center text-sm">
              {view.hasRemovableFilters
                ? "Tidak ada pembayaran yang cocok dengan filter."
                : "Belum ada pembayaran confirmed pada rentang ini."}
            </p>
          ) : (
            <>
              {/* Mobile: kartu ringkas; tabel 6 kolom tidak muat di HP. */}
              <ul className="divide-y lg:hidden">
                {view.payments.map((payment) => (
                  <li key={payment.payment_id} className="space-y-1 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium tabular-nums">
                          {payment.invoice_number}
                        </p>
                        <p className="text-muted-foreground text-xs tabular-nums">
                          {WAKTU.format(new Date(payment.paid_at))}
                        </p>
                      </div>
                      <p className="font-medium tabular-nums">
                        {formatRupiah(payment.amount)}
                      </p>
                    </div>
                    <p className="text-sm">{payment.service_name ?? "—"}</p>
                    <p className="text-muted-foreground text-xs">
                      {payment.doctor_name ?? "—"} ·{" "}
                      {PAYMENT_METHOD_LABEL[payment.method as PaymentMethod] ??
                        payment.method}
                    </p>
                  </li>
                ))}
              </ul>

              <div
                className="hidden overflow-x-auto lg:block"
                tabIndex={0}
                role="region"
                aria-label="Rincian pembayaran"
              >
                <table className="w-full text-sm">
                <caption className="sr-only">Rincian pembayaran confirmed</caption>
                <thead>
                  <tr className="text-muted-foreground border-b text-left">
                    <th className="pb-2 pr-4">Waktu WIB</th>
                    <th className="pb-2 pr-4">Invoice</th>
                    <th className="pb-2 pr-4">Layanan</th>
                    <th className="pb-2 pr-4">Dokter</th>
                    <th className="pb-2 pr-4">Metode</th>
                    <th className="pb-2 text-right">Nominal</th>
                  </tr>
                </thead>
                <tbody>
                  {view.payments.map((payment) => (
                    <tr key={payment.payment_id} className="border-t">
                      <td className="py-3 pr-4 whitespace-nowrap tabular-nums">
                        {WAKTU.format(new Date(payment.paid_at))}
                      </td>
                      <td className="py-3 pr-4 font-medium whitespace-nowrap tabular-nums">
                        {payment.invoice_number}
                      </td>
                      <td className="py-3 pr-4">{payment.service_name ?? "—"}</td>
                      <td className="py-3 pr-4">{payment.doctor_name ?? "—"}</td>
                      <td className="py-3 pr-4">
                        {PAYMENT_METHOD_LABEL[payment.method as PaymentMethod] ??
                          payment.method}
                      </td>
                      <td className="py-3 text-right tabular-nums">
                        {formatRupiah(payment.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
