import { connection } from "next/server";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  Clock,
  History,
  Inbox,
  ListOrdered,
  Search,
  Stethoscope,
  Users,
} from "lucide-react";
import { FormSheet } from "@/components/form-sheet";
import { PageHeader } from "@/components/page-header";
import { VisitStatusBadge } from "@/components/visit-status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { TransitionForm } from "@/components/visit-transition-form";
import { requireStaff } from "@/lib/auth/session";
import { listOwnerPetOptions } from "@/lib/db/patients";
import { listDoctors } from "@/lib/db/public-booking";
import { listActiveVisitServices } from "@/lib/db/services";
import {
  countPendingBookings,
  listConfirmedVisits,
  listQueueHistory,
  listQueueRows,
  type QueueHistoryRow,
} from "@/lib/db/queue";
import { PET_SPECIES_LABEL, type PetSpecies } from "@/lib/domain/patient";
import {
  antreanTransitions,
  requiresPriority,
  selectActiveQueueRow,
  sortQueue,
  type QueueRow,
} from "@/lib/domain/queue";
import { todayWib } from "@/lib/domain/scheduling";
import { SERVICE_CATEGORIES, type ServiceCategory } from "@/lib/domain/service";
import { isTransferred, serviceModule, transferHref } from "@/lib/domain/visit-transfer";
import type { VisitStatus } from "@/lib/domain/visit-status";
import type { StaffRole } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { CheckInForm, QuickCheckIn, TriageForm } from "./forms";

export const instant = false;

const CLINICAL_ROLES: readonly StaffRole[] = ["admin", "vet", "paramedic"];
/** Status yang langkah klinisnya dibuka di halaman periksa (/admin/medis). */
const CLINICAL_STATUSES: readonly VisitStatus[] = ["triaged", "in_exam", "treatment"];

/** Link "Buka pemeriksaan" hanya untuk peran klinis pada status terkait. */
function canOpenExam(role: StaffRole, status: VisitStatus): boolean {
  return CLINICAL_ROLES.includes(role) && CLINICAL_STATUSES.includes(status);
}

/** Urutan prioritas tombol di panel pasien aktif: selesai periksa dulu. */
const PANEL_ORDER: Partial<Record<VisitStatus, number>> = {
  awaiting_payment: 0,
  in_exam: 1,
  treatment: 2,
};

const FILTERS = [
  { value: "all", label: "Semua" },
  { value: "checked_in", label: "Menunggu" },
  { value: "triaged", label: "Triase" },
  { value: "awaiting_payment", label: "Bayar" },
] as const;

function speciesLabel(value: string): string {
  return PET_SPECIES_LABEL[value as PetSpecies] ?? value;
}

function categoryLabel(category: string | null): string | null {
  if (!category) return null;
  return SERVICE_CATEGORIES[category as ServiceCategory] ?? category;
}

/**
 * Transisi tombol per baris. Layanan non-klinis tidak melewati triase/pemeriksaan:
 * satu-satunya aksi yang tersisa di antrean adalah batal. Pindah modul ditangani
 * tombol tersendiri.
 */
function rowTransitions(row: QueueRow, role: StaffRole): VisitStatus[] {
  const transitions = antreanTransitions(row.status as VisitStatus, role, row.priority);
  return serviceModule(row.service_category)
    ? transitions.filter((to) => to === "cancelled")
    : transitions;
}

/** Tombol pindah hanya untuk kunjungan mentah yang belum dipanggil klinis. */
function TransferLink({ row, target }: { row: QueueRow; target: NonNullable<ReturnType<typeof serviceModule>> }) {
  return (
    <Button asChild size="sm" variant="outline">
      <Link
        href={transferHref(target, {
          visitId: row.id,
          petId: row.pet_id,
          serviceId: row.service_id,
        })}
      >
        Pindah ke {target.label}
      </Link>
    </Button>
  );
}

function longDate(date: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(new Date(`${date}T12:00:00+07:00`));
}

function timeWib(iso: string | null): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(new Date(iso));
}

function waitMinutes(checkedInAt: string | null): number | null {
  if (!checkedInAt) return null;
  return Math.max(0, Math.floor((Date.now() - new Date(checkedInAt).getTime()) / 60000));
}

function waitLabel(minutes: number | null): string {
  if (minutes === null) return "—";
  if (minutes < 60) return `${minutes} mnt`;
  return `${Math.floor(minutes / 60)} j ${minutes % 60} m`;
}

function waitTone(minutes: number | null): string {
  if (minutes === null) return "text-muted-foreground";
  if (minutes >= 30) return "text-danger";
  if (minutes >= 15) return "text-warning";
  return "text-success";
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function hrefFor(params: { q: string; status: string }): string {
  const search = new URLSearchParams();
  if (params.q.trim()) search.set("q", params.q.trim());
  if (params.status !== "all") search.set("status", params.status);
  const query = search.toString();
  return query ? `/admin/antrean?${query}` : "/admin/antrean";
}

function StatCard({
  icon,
  label,
  value,
  hint,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  hint: string;
  tone?: string;
}) {
  return (
    <Card className="flex-row items-center gap-3 px-4 py-3">
      <span
        className={cn(
          "bg-accent text-accent-foreground grid size-9 shrink-0 place-items-center rounded-lg",
          tone,
        )}
      >
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
          {label}
        </p>
        <p className="font-heading tabular text-xl leading-tight font-semibold">{value}</p>
        <p className="text-muted-foreground truncate text-xs">{hint}</p>
      </div>
    </Card>
  );
}

function ActivePanel({
  row,
  role,
  canClinical,
}: {
  row: QueueRow | null;
  role: StaffRole;
  canClinical: boolean;
}) {
  if (!row) {
    return (
      <Card
        data-testid="active-patient"
        className="items-center justify-center gap-1 border-dashed py-16 text-center"
      >
        <p className="font-heading text-muted-foreground text-5xl font-bold tracking-tighter">--</p>
        <p className="text-muted-foreground mt-2 max-w-xs text-sm">
          Belum ada pasien yang dipanggil. Tekan “Panggil” pada antrean
          berikutnya, lalu isi tanda vitalnya di panel ini.
        </p>
      </Card>
    );
  }

  const status = row.status as VisitStatus;
  const minutes = waitMinutes(row.checked_in_at);
  const target = serviceModule(row.service_category);
  const transitions = rowTransitions(row, role).sort(
    (a, b) => (PANEL_ORDER[a] ?? 50) - (PANEL_ORDER[b] ?? 50),
  );
  const showTriage = canClinical && status === "triaged" && !target;
  const showTransfer = target && status === "checked_in";
  const openExam = canOpenExam(role, status) && !target;

  return (
    <Card
      data-testid="active-patient"
      className={cn(
        "relative gap-0 overflow-hidden py-0",
        row.priority ? "border-danger/40" : "border-primary/30",
      )}
    >
      <div className={cn("h-1", row.priority ? "bg-danger" : "bg-primary")} />
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4">
        <span
          className={cn(
            "inline-flex items-center gap-2 text-[11px] font-semibold tracking-widest uppercase",
            row.priority ? "text-danger" : "text-accent-foreground",
          )}
        >
          <span className={cn("size-2 rounded-full", row.priority ? "bg-danger" : "bg-success")} />
          Sedang dilayani
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {row.priority && (
            <Badge variant="destructive">
              <AlertTriangle className="size-3" />
              Darurat
            </Badge>
          )}
          {categoryLabel(row.service_category) && (
            <Badge variant="outline">{categoryLabel(row.service_category)}</Badge>
          )}
          <VisitStatusBadge status={status} />
        </div>
      </div>

      <div className="grid gap-4 px-5 py-4 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center sm:gap-7">
        <div>
          <p className="text-muted-foreground text-[11px] font-semibold tracking-widest uppercase">
            Nomor antrean
          </p>
          <p
            className={cn(
              "font-heading tabular text-8xl leading-none font-bold tracking-tighter xl:text-[7.5rem]",
              row.priority ? "text-danger" : "text-accent-foreground",
            )}
          >
            {pad(row.queue_number)}
          </p>
          <p className="text-muted-foreground tabular mt-2 text-xs">
            {row.checked_in_at
              ? `Check-in ${timeWib(row.checked_in_at)} · menunggu ${waitLabel(minutes)}`
              : "Belum check-in"}
          </p>
        </div>

        <div className="min-w-0">
          <p className="font-heading text-2xl font-semibold">{row.pet_name}</p>
          <p className="text-muted-foreground text-sm">{speciesLabel(row.species)}</p>
          <p className="text-muted-foreground mt-1 text-sm">
            {row.client_name} · <span className="tabular">{row.client_phone}</span>
          </p>
          {row.chief_complaint && (
            <p className="mt-2 text-[15px] font-medium">“{row.chief_complaint}”</p>
          )}
          <p className="text-muted-foreground mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
            <span className="inline-flex items-center gap-1.5">
              <Stethoscope className="size-3.5" />
              {row.doctor_name ?? "Dokter belum ditentukan"}
            </span>
            <span className={cn("inline-flex items-center gap-1.5", waitTone(minutes))}>
              <Clock className="size-3.5" />
              Menunggu {waitLabel(minutes)}
            </span>
          </p>
        </div>
      </div>

      {/* Triase di panel: pasien sudah dipanggil, jadi tanda vital diisi di sini. */}
      {showTriage && (
        <div className="border-t">
          <p className="text-muted-foreground px-5 pt-3 text-[11px] font-semibold tracking-widest uppercase">
            Tanda vital
          </p>
          <TriageForm
            visitId={row.id}
            suggestedPriority={requiresPriority(row.chief_complaint)}
          />
        </div>
      )}

      {(transitions.length > 0 || showTransfer || openExam) && (
        <div className="mt-auto flex flex-wrap items-center gap-2 border-t px-5 py-3">
          {showTransfer && target && <TransferLink row={row} target={target} />}
          {transitions.length > 0 && (
            <TransitionForm
              visitId={row.id}
              transitions={transitions}
              priority={row.priority}
              size="default"
              className="w-auto"
            />
          )}
          {openExam && (
            <Button asChild variant="outline" size="default">
              <Link href={`/admin/medis?visit_id=${row.id}`}>
                <Stethoscope className="size-4" />
                Buka pemeriksaan
              </Link>
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}

function QueueRowItem({ row, role }: { row: QueueRow; role: StaffRole }) {
  const status = row.status as VisitStatus;
  const minutes = waitMinutes(row.checked_in_at);
  const target = serviceModule(row.service_category);
  const category = categoryLabel(row.service_category);
  // Baris antrean berikutnya tidak lagi mengisi triase: aksinya memanggil
  // (plus batal / lompat darurat), tanda vital diisi di panel "Sedang dilayani".
  const transitions = rowTransitions(row, role);
  const openExam = canOpenExam(role, status) && !target;
  const showTransfer = target && status === "checked_in";

  return (
    <li
      data-queue-number={row.queue_number}
      className={cn("px-4 py-3", row.priority && "bg-danger/5")}
    >
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "font-heading tabular bg-secondary grid size-9 shrink-0 place-items-center rounded-lg text-sm font-semibold",
            row.priority && "bg-danger/10 text-danger",
          )}
        >
          {pad(row.queue_number)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="text-sm font-semibold">{row.pet_name}</p>
            <span className="text-muted-foreground text-[11px]">{speciesLabel(row.species)}</span>
            {category && <Badge variant="outline">{category}</Badge>}
            {row.priority && <Badge variant="destructive">Darurat</Badge>}
            <VisitStatusBadge status={status} />
            <span
              className={cn(
                "tabular ml-auto inline-flex items-center gap-1 text-[11px] font-medium",
                waitTone(minutes),
              )}
            >
              <Clock className="size-3" />
              {waitLabel(minutes)}
            </span>
          </div>
          <p className="text-muted-foreground truncate text-xs">
            {row.client_name} · {row.doctor_name ?? "Dokter belum ditentukan"}
            {row.service_name ? ` · ${row.service_name}` : ""}
          </p>
          {(transitions.length > 0 || openExam || showTransfer) && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {showTransfer && target && <TransferLink row={row} target={target} />}
              {transitions.length > 0 && (
                <TransitionForm
                  visitId={row.id}
                  transitions={transitions}
                  priority={row.priority}
                  className="w-auto"
                />
              )}
              {openExam && (
                <Button asChild variant="outline" size="sm">
                  <Link href={`/admin/medis?visit_id=${row.id}`}>Buka pemeriksaan</Link>
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </li>
  );
}

function HistoryTable({ rows }: { rows: QueueHistoryRow[] }) {
  if (rows.length === 0) {
    return (
      <p className="text-muted-foreground border-t px-5 py-8 text-center text-sm">
        Belum ada kunjungan selesai hari ini.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto border-t">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-muted-foreground border-b text-left text-[11px] tracking-wide uppercase">
            <th className="px-4 py-2.5 font-medium">No</th>
            <th className="px-4 py-2.5 font-medium">Pasien</th>
            <th className="hidden px-4 py-2.5 font-medium md:table-cell">Klien</th>
            <th className="hidden px-4 py-2.5 font-medium lg:table-cell">Dokter</th>
            <th className="px-4 py-2.5 font-medium">Status</th>
            <th className="px-4 py-2.5 font-medium">Selesai</th>
            <th className="px-4 py-2.5 text-right font-medium">Aksi</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className={cn("border-b last:border-0", row.priority && "bg-danger/5")}>
              <td className="tabular text-muted-foreground px-4 py-2.5 font-medium">
                {row.queue_number ? pad(row.queue_number) : "—"}
              </td>
              <td className="px-4 py-2.5">
                <p className="font-medium">{row.pet_name}</p>
                <p className="text-muted-foreground text-xs">{speciesLabel(row.species)}</p>
              </td>
              <td className="hidden px-4 py-2.5 md:table-cell">{row.client_name}</td>
              <td className="text-muted-foreground hidden px-4 py-2.5 lg:table-cell">
                {row.doctor_name ?? "—"}
              </td>
              <td className="px-4 py-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <VisitStatusBadge status={row.status as VisitStatus} />
                  {isTransferred(row.cancellation_reason) && (
                    <Badge variant="secondary" title={row.cancellation_reason ?? undefined}>
                      Dipindah
                    </Badge>
                  )}
                </div>
              </td>
              <td className="tabular text-muted-foreground px-4 py-2.5">
                {timeWib(row.finished_at)}
              </td>
              <td className="px-4 py-2.5 text-right">
                <Button asChild variant="ghost" size="sm">
                  <Link href={`/admin/medis?visit_id=${row.id}`}>Rekam medis</Link>
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function AntreanPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  await connection();
  const staff = await requireStaff();
  const date = todayWib();
  const { q = "", status = "all" } = await searchParams;

  const [rows, confirmed, owners, doctors, services, history, pendingBookings] =
    await Promise.all([
      listQueueRows(date),
      listConfirmedVisits(date),
      listOwnerPetOptions(),
      listDoctors(),
      listActiveVisitServices(),
      listQueueHistory(date),
      countPendingBookings(date),
    ]);

  const sorted = sortQueue(rows);
  const current = selectActiveQueueRow(sorted);
  const waiting = sorted.filter((row) => row.id !== current?.id);
  const canClinical = CLINICAL_ROLES.includes(staff.role);

  const query = q.trim().toLowerCase();
  const visibleWaiting = waiting.filter((row) => {
    const matchStatus = status === "all" || row.status === status;
    const haystack = `${row.pet_name} ${row.client_name} ${row.doctor_name ?? ""} ${row.species} ${row.service_name ?? ""}`
      .toLowerCase();
    return matchStatus && (!query || haystack.includes(query));
  });

  const waits = sorted
    .map((row) => waitMinutes(row.checked_in_at))
    .filter((minutes): minutes is number => minutes !== null);
  const averageWait = waits.length
    ? Math.round(waits.reduce((total, minutes) => total + minutes, 0) / waits.length)
    : null;
  const doneToday = history.filter(
    (row) => row.status === "completed" || row.status === "paid",
  ).length;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5">
      <PageHeader title="Antrean" eyebrow={longDate(date)}>
        <FormSheet label="Tambah pasien" title="Tambah pasien ke antrean">
          <CheckInForm
            owners={owners}
            doctors={doctors}
            services={services}
            bookings={confirmed}
          />
        </FormSheet>
      </PageHeader>

      <section aria-label="Ringkasan antrean" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          icon={<Users className="size-4" />}
          label="Menunggu"
          value={waiting.length}
          hint={
            waiting.some((row) => row.priority)
              ? `${waiting.filter((row) => row.priority).length} pasien darurat`
              : "Di ruang tunggu"
          }
          tone={waiting.some((row) => row.priority) ? "bg-danger/10 text-danger" : undefined}
        />
        <StatCard
          icon={<CalendarCheck className="size-4" />}
          label="Booking belum datang"
          value={pendingBookings}
          hint={pendingBookings > 0 ? "Menunggu check-in" : "Belum ada booking"}
        />
        <StatCard
          icon={<CheckCircle2 className="size-4" />}
          label="Selesai hari ini"
          value={doneToday}
          hint="Kunjungan selesai"
          tone="bg-success/10 text-success"
        />
        <StatCard
          icon={<Clock className="size-4" />}
          label="Rata-rata tunggu"
          value={waitLabel(averageWait)}
          hint={`Dari ${rows.length} pasien aktif`}
        />
      </section>

      {confirmed.length > 0 && (
        <Card className="border-primary/30 bg-accent/60 flex-row flex-wrap items-center gap-3 px-4 py-3">
          <span className="bg-card text-accent-foreground grid size-9 shrink-0 place-items-center rounded-lg">
            <Inbox className="size-4" />
          </span>
          <div className="min-w-40">
            <p className="text-sm font-medium">{confirmed.length} booking siap check-in</p>
            <p className="text-muted-foreground text-xs">Konfirmasi kehadiran hari ini.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            {confirmed.map((visit) => (
              <div
                key={visit.id}
                className="bg-card flex items-center gap-2 rounded-lg border px-2.5 py-1.5"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium">
                    {visit.pet_name}{" "}
                    <span className="text-muted-foreground tabular">
                      · {timeWib(visit.scheduled_at)}
                    </span>
                  </p>
                  <p className="text-muted-foreground truncate text-[11px]">
                    {visit.client_name} · {visit.doctor_name ?? "Dokter belum ditentukan"}
                  </p>
                </div>
                {visit.service_id ? (
                  <QuickCheckIn visitId={visit.id} petName={visit.pet_name} />
                ) : (
                  <span className="text-muted-foreground text-[11px]">Pilih layanan di form</span>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="grid items-stretch gap-5 lg:grid-cols-[minmax(0,1.62fr)_minmax(0,1fr)]">
        <ActivePanel row={current} role={staff.role} canClinical={canClinical} />

        <Card className="flex flex-col gap-0 py-0">
          <div className="px-4 pt-4 pb-2">
            <p className="font-heading flex items-center gap-2 text-base font-semibold">
              <ListOrdered className="size-4" />
              Antrean berikutnya
              <Badge variant="secondary">{waiting.length}</Badge>
            </p>
            <p className="text-muted-foreground text-xs">Urut sesuai prioritas dan nomor.</p>
          </div>

          <div className="space-y-2 px-4 pb-3">
            <form method="get" className="relative">
              {status !== "all" && <input type="hidden" name="status" value={status} />}
              <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
              <Input
                name="q"
                defaultValue={q}
                placeholder="Cari hewan, klien, dokter…"
                aria-label="Cari antrean berikutnya"
                className="h-9 pl-8 text-sm"
              />
            </form>
            <div className="flex flex-wrap gap-1">
              {FILTERS.map((filter) => {
                const count =
                  filter.value === "all"
                    ? waiting.length
                    : waiting.filter((row) => row.status === filter.value).length;
                return (
                  <Link
                    key={filter.value}
                    href={hrefFor({ q, status: filter.value })}
                    className={cn(
                      "inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs transition-colors",
                      status === filter.value
                        ? "bg-foreground text-background border-foreground"
                        : "text-muted-foreground hover:bg-muted",
                    )}
                  >
                    {filter.label}
                    <span className="tabular text-[10px] opacity-70">{count}</span>
                  </Link>
                );
              })}
            </div>
          </div>

          {visibleWaiting.length === 0 ? (
            <p className="text-muted-foreground border-t px-4 py-8 text-center text-sm">
              {waiting.length === 0
                ? "Belum ada pasien menunggu."
                : "Tidak ada pasien yang cocok."}
            </p>
          ) : (
            <ul className="divide-y border-t">
              {visibleWaiting.map((row) => (
                <QueueRowItem key={row.id} row={row} role={staff.role} />
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="gap-0 py-0">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div>
            <p className="font-heading flex items-center gap-2 text-base font-semibold">
              <History className="size-4" />
              Riwayat antrean hari ini
            </p>
            <p className="text-muted-foreground text-xs">
              Kunjungan yang sudah selesai atau dibatalkan.
            </p>
          </div>
          <Badge variant="secondary">{history.length}</Badge>
        </div>
        <HistoryTable rows={history} />
      </Card>
    </div>
  );
}
