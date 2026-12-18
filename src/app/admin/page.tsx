import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { AlertTriangle, ArrowRight, Building2, CalendarClock, Download, Pill, Receipt, ScrollText, Syringe } from "lucide-react";
import { AgendaWeek } from "@/components/agenda-week";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getSession } from "@/lib/auth/session";
import { getServiceColors, listAgenda } from "@/lib/db/agenda";
import { getClinicProfile } from "@/lib/db/clinic";
import { listInvoiceSummaries } from "@/lib/db/billing";
import { listBookingRequests } from "@/lib/db/bookings";
import { listDrugStock, listExpiringBatches } from "@/lib/db/inventory";
import { listOwnerPetOptions } from "@/lib/db/patients";
import { listDoctors, listPublicBookedSlotsRange, listPublicSchedule, listPublicTimeOff } from "@/lib/db/public-booking";
import { listActiveVisitServices } from "@/lib/db/services";
import { listVaccineDue } from "@/lib/db/vaccinations";
import { weekStart } from "@/lib/domain/agenda";
import { auditPurgeNotice } from "@/lib/domain/audit";
import { clinicProfileStatus } from "@/lib/domain/clinic-profile";
import { stockLevel } from "@/lib/domain/inventory";
import { formatRupiah } from "@/lib/domain/money";
import { addDays, BOOKING_WINDOW_DAYS, todayWib } from "@/lib/domain/scheduling";
import { cn } from "@/lib/utils";
import { isSupabaseConfigured } from "@/lib/supabase/client";

type AttentionItem = {
  tone: string;
  icon: typeof Syringe;
  title: string;
  detail: string;
  href: string;
};

export const instant = false;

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
      tone: "bg-pastel-sky text-[oklch(0.5_0.12_240)]",
      icon: CalendarClock,
      title: `${pendingBookings} permintaan booking menunggu`,
      detail: "Konfirmasi atau tolak di halaman antrean",
      href: "/admin/antrean",
    });
  }
  if (dueSoon.length > 0) {
    attention.push({
      tone: "bg-pastel-lilac text-[oklch(0.5_0.13_300)]",
      icon: Syringe,
      title: `${dueSoon.length} vaksin jatuh tempo`,
      detail: "Jatuh tempo dalam 7 hari atau sudah terlambat",
      href: "/admin/vaksinasi",
    });
  }
  if (expiring.length > 0) {
    attention.push({
      tone: "bg-pastel-butter text-[oklch(0.5_0.11_80)]",
      icon: AlertTriangle,
      title: `${expiring.length} batch kedaluwarsa < 60 hari`,
      detail: `${expiring[0].drug_name}${expiring[0].batch_number ? ` · ${expiring[0].batch_number}` : ""} · ${expiring[0].expiry_date}`,
      href: "/admin/farmasi",
    });
  }
  if (lowStock.length > 0) {
    attention.push({
      tone: "bg-pastel-rose text-destructive",
      icon: Pill,
      title: `${lowStock.length} obat stok menipis`,
      detail: `${lowStock[0].name}${lowStock.length > 1 ? ` +${lowStock.length - 1} lainnya` : ""}`,
      href: "/admin/farmasi",
    });
  }
  if (outstanding.length > 0) {
    attention.push({
      tone: "bg-pastel-peach text-[oklch(0.5_0.1_55)]",
      icon: Receipt,
      title: `${outstanding.length} tagihan belum lunas`,
      detail: `Total ${formatRupiah(outstandingTotal)}`,
      href: "/admin/kasir",
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Perlu perhatian</CardTitle>
        <CardDescription>Tindak lanjut hari ini</CardDescription>
        {attention.length > 0 && (
          <CardAction>
            <span className="bg-destructive/10 text-destructive rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums">
              {attention.length}
            </span>
          </CardAction>
        )}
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
                <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", item.tone)}>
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
    <Card aria-hidden="true">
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
  const monday = weekStart(today);

  const [agenda, colors, bookings, session, profile, owners, doctors, services, schedule, timeOff, occupied] =
    await Promise.all([
      listAgenda(monday, addDays(monday, 6)),
      getServiceColors(),
      listBookingRequests(),
      getSession(),
      isSupabaseConfigured() ? getClinicProfile() : null,
      listOwnerPetOptions(),
      listDoctors(),
      listActiveVisitServices(),
      listPublicSchedule(),
      listPublicTimeOff(),
      listPublicBookedSlotsRange(today, addDays(today, BOOKING_WINDOW_DAYS)),
    ]);
  const purge = session?.staff?.role === "admin" ? auditPurgeNotice(today) : null;
  const clinicStatus = session?.staff?.role === "admin" && profile ? clinicProfileStatus(profile) : null;
  const closedWeekdays = (profile?.opening_hours ?? []).filter((h) => "closed" in h && h.closed).map((h) => h.day);
  const pendingBookings = bookings.filter((row) => row.status === "pending");
  const bookingOptions = {
    owners,
    doctors,
    services,
    rules: schedule.map((rule) => ({ ...rule, active: true })),
    timeOff,
    occupied: occupied.map((slot) => ({
      doctor_id: slot.doctor_id,
      start: slot.scheduled_at,
      end: slot.scheduled_end_at,
    })),
    minDate: today,
    maxDate: addDays(today, BOOKING_WINDOW_DAYS),
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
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

      <AgendaWeek
        rows={agenda}
        monday={monday}
        selected={today}
        today={today}
        colors={colors}
        closedWeekdays={closedWeekdays}
        canOpenVisit={["admin", "vet", "paramedic"].includes(session?.staff?.role ?? "")}
        canBook={Boolean(session?.staff)}
        bookingOptions={bookingOptions}
      />

      <Suspense fallback={<AttentionSkeleton />}>
        <AttentionPanel
          pendingBookings={pendingBookings.length}
          showStock={["admin", "vet", "paramedic"].includes(session?.staff?.role ?? "")}
        />
      </Suspense>
    </div>
  );
}
