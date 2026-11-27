import { connection } from "next/server";
import { AlertTriangle, Clock, HeartPulse, Inbox, ListOrdered, Plus, Stethoscope } from "lucide-react";
import { VisitStatusBadge } from "@/components/visit-status-badge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireStaff } from "@/lib/auth/session";
import { listOwnerPetOptions } from "@/lib/db/patients";
import { listDoctors } from "@/lib/db/public-booking";
import { listConfirmedVisits, listQueueRows } from "@/lib/db/queue";
import { PET_SPECIES_LABEL, type PetSpecies } from "@/lib/domain/patient";
import {
  availableTransitions,
  requiresPriority,
  sortQueue,
  type QueueRow,
} from "@/lib/domain/queue";
import { todayWib } from "@/lib/domain/scheduling";
import type { VisitStatus } from "@/lib/domain/visit-status";
import type { StaffRole } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { BookingCheckInForm, TriageForm, TransitionForm, WalkInForm } from "./forms";

export const instant = false;

const CLINICAL_ROLES: readonly StaffRole[] = ["owner", "admin", "vet", "paramedic"];

function speciesLabel(value: string): string {
  return PET_SPECIES_LABEL[value as PetSpecies] ?? value;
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

function waitLabel(checkedInAt: string | null): string {
  if (!checkedInAt) return "-";
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(checkedInAt).getTime()) / 60000));
  if (minutes < 60) return `${minutes} mnt`;
  const hours = Math.floor(minutes / 60);
  return `${hours} j ${minutes % 60} m`;
}

function QueueList({
  rows,
  role,
  canTriage,
}: {
  rows: QueueRow[];
  role: StaffRole;
  canTriage: boolean;
}) {
  return (
    <ul className="divide-y">
      {rows.map((row) => {
        const status = row.status as VisitStatus;
        const transitions = availableTransitions(status, role, row.priority).filter(
          (to) => !(canTriage && to === "triaged"),
        );
        const showTriage = canTriage && (status === "checked_in" || status === "triaged");

        return (
          <li
            key={row.id}
            data-queue-number={row.queue_number}
            className={cn(
              "flex flex-col gap-3 px-5 py-4 xl:flex-row xl:items-start xl:gap-6",
              row.priority && "bg-danger/5",
            )}
          >
            <div className="flex min-w-0 flex-1 gap-4">
              <span className="font-heading tabular text-muted-foreground w-8 shrink-0 pt-0.5 text-lg leading-6 font-semibold">
                {String(row.queue_number).padStart(2, "0")}
              </span>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <p className="text-[15px] font-semibold">{row.pet_name}</p>
                  <span className="text-muted-foreground text-xs">{speciesLabel(row.species)}</span>
                  {row.priority && (
                    <Badge variant="outline" className="border-danger/40 text-danger">
                      Darurat
                    </Badge>
                  )}
                  <span className="ml-auto">
                    <VisitStatusBadge status={status} />
                  </span>
                </div>
                <p className="text-muted-foreground text-sm">
                  {row.owner_name} · <span className="tabular">{row.owner_phone}</span>
                </p>
                {row.chief_complaint && <p className="text-sm">{row.chief_complaint}</p>}
                <p className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs">
                  <span className="inline-flex items-center gap-1.5">
                    <Stethoscope className="size-3.5" />
                    {row.doctor_name ?? "Dokter belum ditentukan"}
                  </span>
                  <span className="tabular inline-flex items-center gap-1.5">
                    <Clock className="size-3.5" />
                    Menunggu {waitLabel(row.checked_in_at)}
                  </span>
                </p>
              </div>
            </div>

            {(transitions.length > 0 || showTriage) && (
              <div className="flex flex-col gap-2 pl-12 xl:w-80 xl:shrink-0 xl:items-end xl:pl-0">
                {showTriage && (
                  <details className="bg-card w-full rounded-lg border text-left">
                    <summary className="flex h-9 cursor-pointer list-none items-center gap-1.5 px-3 text-sm font-medium">
                      <HeartPulse className="size-4" />
                      Isi tanda vital &amp; triase
                    </summary>
                    <div className="border-t">
                      <TriageForm visitId={row.id} suggestedPriority={requiresPriority(row.chief_complaint)} />
                    </div>
                  </details>
                )}
                <TransitionForm visitId={row.id} transitions={transitions} priority={row.priority} />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export default async function AntreanPage() {
  await connection();
  const staff = await requireStaff();
  const date = todayWib();

  const [rows, confirmed, owners, doctors] = await Promise.all([
    listQueueRows(date),
    listConfirmedVisits(),
    listOwnerPetOptions(),
    listDoctors(),
  ]);

  const sorted = sortQueue(rows);
  const urgent = sorted.filter((row) => row.priority);
  const regular = sorted.filter((row) => !row.priority);
  const canTriage = CLINICAL_ROLES.includes(staff.role);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <PageHeader title="Antrean" eyebrow={longDate(date)} actionLabel="Tambah pasien" actionHref="#tambah" />

      {urgent.length > 0 && (
        <Card className="border-danger/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="text-danger size-4" />
              Jalur darurat
              <Badge className="bg-danger text-white">{urgent.length}</Badge>
            </CardTitle>
            <CardDescription>Pasien prioritas ditangani lebih dulu.</CardDescription>
          </CardHeader>
          <CardContent className="px-0">
            <QueueList rows={urgent} role={staff.role} canTriage={canTriage} />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ListOrdered className="size-4" />
            Antrean reguler
            {regular.length > 0 && <Badge variant="secondary">{regular.length}</Badge>}
          </CardTitle>
        </CardHeader>
        <CardContent className="px-0">
          {regular.length === 0 ? (
            <p className="text-muted-foreground px-6 py-10 text-center text-sm">
              Belum ada pasien di antrean hari ini.
            </p>
          ) : (
            <QueueList rows={regular} role={staff.role} canTriage={canTriage} />
          )}
        </CardContent>
      </Card>

      <Card id="tambah" className="scroll-mt-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Plus className="size-4" />
            Tambah pasien ke antrean
            {confirmed.length > 0 && <Badge variant="secondary">{confirmed.length} booking</Badge>}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-lg border">
            <p className="px-4 py-3 text-sm font-medium">Datang langsung (walk-in)</p>
            <div className="border-t px-4 py-4">
              <WalkInForm owners={owners} doctors={doctors} />
            </div>
          </div>
          <details className="rounded-lg border">
            <summary className="cursor-pointer list-none px-4 py-3 text-sm font-medium">
              <span className="inline-flex items-center gap-2">
                <Inbox className="size-4" />
                Dari booking terkonfirmasi
                {confirmed.length > 0 && <Badge>{confirmed.length}</Badge>}
              </span>
            </summary>
            <div className="border-t px-4 py-4">
              <BookingCheckInForm bookings={confirmed} />
            </div>
          </details>
        </CardContent>
      </Card>
    </div>
  );
}