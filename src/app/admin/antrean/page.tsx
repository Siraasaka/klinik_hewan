import { connection } from "next/server";
import { AlertTriangle, Inbox, ListOrdered, Plus, Stethoscope } from "lucide-react";
import { VisitStatusBadge } from "@/components/visit-status-badge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import { BookingCheckInForm, TriageForm, TransitionForm, WalkInForm } from "./forms";

export const instant = false;

const CLINICAL_ROLES: readonly StaffRole[] = ["owner", "admin", "vet", "paramedic"];

function speciesLabel(value: string): string {
  return PET_SPECIES_LABEL[value as PetSpecies] ?? value;
}

function waitLabel(checkedInAt: string | null): string {
  if (!checkedInAt) return "—";
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(checkedInAt).getTime()) / 60000));
  if (minutes < 60) return `${minutes} mnt`;
  const hours = Math.floor(minutes / 60);
  return `${hours} j ${minutes % 60} m`;
}

function QueueTable({
  rows,
  role,
  canTriage,
}: {
  rows: QueueRow[];
  role: StaffRole;
  canTriage: boolean;
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-14 pl-6">No</TableHead>
          <TableHead>Hewan & pemilik</TableHead>
          <TableHead className="hidden md:table-cell">Dokter</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="hidden sm:table-cell">Menunggu</TableHead>
          <TableHead className="pr-6 text-right">Aksi</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => {
          const status = row.status as VisitStatus;
          const transitions = availableTransitions(status, role, row.priority).filter(
            (to) => !(canTriage && to === "triaged"),
          );
          const showTriage = canTriage && (status === "checked_in" || status === "triaged");

          return (
            <TableRow key={row.id} className={row.priority ? "bg-danger/5" : undefined}>
              <TableCell className="tabular text-muted-foreground pl-6 align-top">
                {String(row.queue_number).padStart(2, "0")}
              </TableCell>
              <TableCell className="align-top">
                <p className="font-medium">
                  {row.pet_name}{" "}
                  <span className="text-muted-foreground text-xs">· {speciesLabel(row.species)}</span>
                  {row.priority && (
                    <Badge variant="outline" className="border-danger/40 text-danger ml-2">
                      Darurat
                    </Badge>
                  )}
                </p>
                <p className="text-muted-foreground text-xs">
                  {row.owner_name} · <span className="tabular">{row.owner_phone}</span>
                </p>
                {row.chief_complaint && (
                  <p className="text-muted-foreground mt-1 max-w-64 text-xs">{row.chief_complaint}</p>
                )}
              </TableCell>
              <TableCell className="text-muted-foreground hidden align-top text-sm md:table-cell">
                {row.doctor_name ?? "—"}
              </TableCell>
              <TableCell className="align-top">
                <VisitStatusBadge status={status} />
              </TableCell>
              <TableCell className="tabular text-muted-foreground hidden align-top text-sm sm:table-cell">
                {waitLabel(row.checked_in_at)}
              </TableCell>
              <TableCell className="pr-6 align-top text-right">
                <div className="flex flex-col items-end gap-2">
                  <TransitionForm
                    visitId={row.id}
                    transitions={transitions}
                    priority={row.priority}
                  />
                  {showTriage && (
                    <details className="w-full max-w-md rounded-lg border text-left">
                      <summary className="cursor-pointer list-none px-3 py-1.5 text-xs font-medium">
                        <span className="inline-flex items-center gap-1.5">
                          <Stethoscope className="size-3.5" />
                          Tanda vital / triase
                        </span>
                      </summary>
                      <div className="border-t">
                        <TriageForm
                          visitId={row.id}
                          suggestedPriority={requiresPriority(row.chief_complaint)}
                        />
                      </div>
                    </details>
                  )}
                </div>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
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
      <div>
        <h2 className="font-heading text-2xl font-semibold">Antrean</h2>
        <p className="text-muted-foreground mt-1">
          Papan antrean hari ini ({date}). Jalur darurat dipisah di atas, lalu nomor antrean.
        </p>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Plus className="size-4" />
            Tambah pasien ke antrean
          </CardTitle>
          <CardDescription>
            Check-in pasien walk-in (datang langsung) atau dari booking terkonfirmasi.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <details className="rounded-lg border" open>
            <summary className="cursor-pointer list-none px-4 py-3 text-sm font-medium">
              Walk-in
            </summary>
            <div className="border-t px-4 py-4">
              <WalkInForm owners={owners} doctors={doctors} />
            </div>
          </details>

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
            <QueueTable rows={urgent} role={staff.role} canTriage={canTriage} />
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
          <CardDescription>Urut nomor antrean. Pasien darurat ditampilkan terpisah.</CardDescription>
        </CardHeader>
        <CardContent className="px-0">
          {regular.length === 0 ? (
            <p className="text-muted-foreground px-6 py-10 text-center text-sm">
              Belum ada pasien di antrean hari ini.
            </p>
          ) : (
            <QueueTable rows={regular} role={staff.role} canTriage={canTriage} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}