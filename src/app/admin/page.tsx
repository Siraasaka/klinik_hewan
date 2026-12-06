import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarClock,
  CircleCheck,
  Download,
  PawPrint,
  Pill,
  Receipt,
  ScrollText,
  Syringe,
  TrendingUp,
  Users,
} from "lucide-react";
import { VisitStatusBadge } from "@/components/visit-status-badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getSession } from "@/lib/auth/session";
import { getClinicProfile } from "@/lib/db/clinic";
import { getRevenueReport, listInvoiceSummaries } from "@/lib/db/billing";
import { listBookingRequests } from "@/lib/db/bookings";
import { listDrugStock, listExpiringBatches } from "@/lib/db/inventory";
import { listQueueRows } from "@/lib/db/queue";
import { listVaccineDue } from "@/lib/db/vaccinations";
import { auditPurgeNotice } from "@/lib/domain/audit";
import { clinicProfileStatus } from "@/lib/domain/clinic-profile";
import { stockLevel } from "@/lib/domain/inventory";
import { formatRupiah } from "@/lib/domain/money";
import { todayWib } from "@/lib/domain/scheduling";
import { ACTIVE_QUEUE_STATUSES, type VisitStatus } from "@/lib/domain/visit-status";
import { isSupabaseConfigured } from "@/lib/supabase/client";

const DATE_LABEL = new Intl.DateTimeFormat("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

const TIME_LABEL = new Intl.DateTimeFormat("id-ID", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

type AttentionItem = {
  icon: typeof Syringe;
  title: string;
  detail: string;
  href: string;
};

export const instant = false;

/**
 * Daftar tindak lanjut (vaksin, batch kedaluwarsa, tagihan) dimuat di boundary
 * sendiri supaya header, KPI, dan antrean terkirim lebih dulu. `min-h` membuat
 * tinggi kartu sama saat fallback diganti isi (CLS tetap 0).
 */
async function AttentionPanel({
  pendingBookings,
  showStock,
}: {
  pendingBookings: number;
  showStock: boolean;
}) {
  const [vaccineDue, expiring, invoices, drugs] = await Promise.all([
    listVaccineDue(),
    listExpiringBatches(),
    listInvoiceSummaries(),
    showStock ? listDrugStock() : [],
  ]);

  const outstanding = invoices.filter(
    (invoice) =>
      (invoice.status === "issued" || invoice.status === "partial") &&
      invoice.total > invoice.paid_amount,
  );
  const outstandingTotal = outstanding.reduce(
    (sum, invoice) => sum + (invoice.total - invoice.paid_amount),
    0,
  );
  const dueSoon = vaccineDue.filter((row) => row.days_until_due <= 7);
  const lowStock = drugs.filter((drug) => stockLevel(drug.stock, drug.min_stock) !== "ok");

  const attention: AttentionItem[] = [];
  if (pendingBookings > 0) {
    attention.push({
      icon: CalendarClock,
      title: `${pendingBookings} permintaan booking menunggu`,
      detail: "Konfirmasi atau tolak di halaman antrean",
      href: "/admin/antrean",
    });
  }
  if (dueSoon.length > 0) {
    attention.push({
      icon: Syringe,
      title: `${dueSoon.length} vaksin jatuh tempo`,
      detail: "Jatuh tempo dalam 7 hari atau sudah terlambat",
      href: "/admin/vaksinasi",
    });
  }
  if (expiring.length > 0) {
    attention.push({
      icon: AlertTriangle,
      title: `${expiring.length} batch kedaluwarsa < 60 hari`,
      detail: `${expiring[0].drug_name}${expiring[0].batch_number ? ` · ${expiring[0].batch_number}` : ""} · ${expiring[0].expiry_date}`,
      href: "/admin/farmasi",
    });
  }
  if (lowStock.length > 0) {
    attention.push({
      icon: Pill,
      title: `${lowStock.length} obat stok menipis`,
      detail: `${lowStock[0].name}${lowStock.length > 1 ? ` +${lowStock.length - 1} lainnya` : ""}`,
      href: "/admin/farmasi",
    });
  }
  if (outstanding.length > 0) {
    attention.push({
      icon: Receipt,
      title: `${outstanding.length} tagihan belum lunas`,
      detail: `Total ${formatRupiah(outstandingTotal)}`,
      href: "/admin/kasir",
    });
  }

  return (
    <Card className="min-h-[360px]">
      <CardHeader>
        <CardTitle>Perlu perhatian</CardTitle>
        <CardDescription>Tindak lanjut hari ini</CardDescription>
      </CardHeader>
      <CardContent className="space-y-1">
        {attention.length === 0 ? (
          <p className="text-muted-foreground py-6 text-center text-sm">
            Tidak ada yang perlu ditindaklanjuti.
          </p>
        ) : (
          attention.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.title}
                href={item.href}
                className="hover:bg-muted/60 -mx-2 flex items-start gap-3 rounded-lg px-2 py-3 transition-colors"
              >
                <span className="bg-muted grid size-8 shrink-0 place-items-center rounded-lg">
                  <Icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{item.title}</span>
                  <span className="text-muted-foreground block text-xs">{item.detail}</span>
                </span>
                <ArrowRight className="text-muted-foreground mt-1 size-4 shrink-0" />
              </Link>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}

function AttentionSkeleton() {
  return (
    <Card className="min-h-[360px]" aria-hidden="true">
      <CardHeader>
        <CardTitle>Perlu perhatian</CardTitle>
        <CardDescription>Tindak lanjut hari ini</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {[0, 1, 2].map((row) => (
          <div key={row} className="flex animate-pulse items-center gap-3 py-2">
            <div className="bg-muted size-8 shrink-0 rounded-lg" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="bg-muted h-3 w-2/3 rounded" />
              <div className="bg-muted h-2.5 w-1/2 rounded" />
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

export default async function AdminDashboardPage() {
  await connection();
  const today = todayWib();

  // Hanya data lipatan atas yang menahan shell; sisanya streaming (AttentionPanel).
  const [queue, bookings, revenue, session] = await Promise.all([
    listQueueRows(today),
    listBookingRequests(),
    getRevenueReport({ from: today, to: today }),
    getSession(),
  ]);
  const purge = session?.staff?.role === "admin" ? auditPurgeNotice(today) : null;
  const clinicStatus =
    session?.staff?.role === "admin" && isSupabaseConfigured()
      ? clinicProfileStatus(await getClinicProfile())
      : null;

  const activeQueue = queue.filter((row) =>
    ACTIVE_QUEUE_STATUSES.includes(row.status as VisitStatus),
  );
  const done = queue.filter((row) => row.status === "paid" || row.status === "completed");
  const urgent = activeQueue.filter((row) => row.priority).length;

  const pendingBookings = bookings.filter((row) => row.status === "pending");

  const kpis = [
    {
      label: "Antrean aktif",
      value: String(activeQueue.length),
      hint: urgent > 0 ? `${urgent} pasien darurat` : "Pasien di klinik",
      icon: Users,
    },
    {
      label: "Selesai hari ini",
      value: String(done.length),
      hint: `${queue.length} kunjungan hari ini`,
      icon: CircleCheck,
    },
    {
      label: "Pendapatan hari ini",
      value: formatRupiah(revenue.total),
      hint: "Pembayaran terkonfirmasi",
      icon: TrendingUp,
    },
    {
      label: "Booking menunggu",
      value: String(pendingBookings.length),
      hint: "Perlu dikonfirmasi",
      icon: CalendarClock,
    },
  ];

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-muted-foreground text-sm">{DATE_LABEL.format(new Date())}</p>
          <h1 className="font-heading mt-1 text-2xl font-semibold">Ringkasan hari ini</h1>
        </div>
        <Button asChild>
          <Link href="/admin/antrean">
            Buka antrean
            <ArrowRight className="size-4" />
          </Link>
        </Button>
      </div>

      {clinicStatus && !clinicStatus.complete && (
        <Card
          data-tour="admin-clinic-setup"
          className="border-primary/30 bg-primary/5 flex-row flex-wrap items-center gap-3 px-4 py-3"
        >
          <span className="bg-primary/10 text-primary grid size-9 shrink-0 place-items-center rounded-lg">
            <Building2 className="size-4" />
          </span>
          <div className="min-w-48 flex-1">
            <p className="text-sm font-medium">
              Langkah pertama: lengkapi informasi klinik
            </p>
            <p className="text-muted-foreground text-xs">
              Belum lengkap: {clinicStatus.missing.join(", ")}. Data ini dipakai
              di landing page, struk, dan pesan WA.
            </p>
          </div>
          <Button asChild size="sm">
            <Link href="/admin/pengaturan?tab=profil">
              Lengkapi sekarang
              <ArrowRight className="size-4" />
            </Link>
          </Button>
        </Card>
      )}

      {purge && (
        <Card className="border-warning/40 bg-warning/5 flex-row flex-wrap items-center gap-3 px-4 py-3">
          <span className="bg-warning/15 text-warning grid size-9 shrink-0 place-items-center rounded-lg">
            <ScrollText className="size-4" />
          </span>
          <div className="min-w-48 flex-1">
            <p className="text-sm font-medium">
              Audit log {purge.monthLabel} dihapus {purge.purgeLabel}
              {purge.daysLeft > 1 ? ` (${purge.daysLeft} hari lagi)` : " (besok)"}
            </p>
            <p className="text-muted-foreground text-xs">Unduh CSV kalau perlu disimpan.</p>
          </div>
          <Button asChild size="sm" variant="outline">
            <a href="/api/admin/audit-log.csv" download>
              <Download className="size-4" />
              Unduh CSV
            </a>
          </Button>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label}>
              <CardContent className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
                    {kpi.label}
                  </p>
                  <p className="tabular font-heading mt-2 text-2xl font-semibold">
                    {kpi.value}
                  </p>
                  <p className="text-muted-foreground mt-1 text-xs">{kpi.hint}</p>
                </div>
                <span className="bg-accent text-accent-foreground grid size-9 place-items-center rounded-lg">
                  <Icon className="size-4" />
                </span>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Antrean sekarang</CardTitle>
            <CardDescription>Pasien yang sedang di klinik</CardDescription>
            <CardAction>
              <Button variant="outline" size="sm" asChild>
                <Link href="/admin/antrean">Lihat semua</Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent className="px-0">
            {activeQueue.length === 0 ? (
              <p className="text-muted-foreground px-6 py-8 text-center text-sm">
                Belum ada pasien di antrean hari ini.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12 pl-6">No</TableHead>
                    <TableHead>Pasien</TableHead>
                    <TableHead className="hidden sm:table-cell">Klien</TableHead>
                    <TableHead className="hidden md:table-cell">Dokter</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="pr-6 text-right">Check-in</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activeQueue.slice(0, 6).map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="tabular text-muted-foreground pl-6">
                        {String(row.queue_number).padStart(2, "0")}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className="bg-secondary grid size-7 place-items-center rounded-full">
                            <PawPrint className="size-3.5" />
                          </span>
                          <div>
                            <p className="font-medium">{row.pet_name}</p>
                            <p className="text-muted-foreground text-xs">{row.species}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">{row.client_name}</TableCell>
                      <TableCell className="text-muted-foreground hidden md:table-cell">
                        {row.doctor_name ?? "—"}
                      </TableCell>
                      <TableCell>
                        <VisitStatusBadge status={row.status as VisitStatus} />
                      </TableCell>
                      <TableCell className="tabular text-muted-foreground pr-6 text-right">
                        {row.checked_in_at ? TIME_LABEL.format(new Date(row.checked_in_at)) : "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Suspense fallback={<AttentionSkeleton />}>
          <AttentionPanel
            pendingBookings={pendingBookings.length}
            showStock={["admin", "vet", "paramedic"].includes(session?.staff?.role ?? "")}
          />
        </Suspense>
      </div>
    </div>
  );
}
