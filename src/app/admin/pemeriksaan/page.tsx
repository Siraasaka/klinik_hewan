import { connection } from "next/server";
import Link from "next/link";
import { AlertTriangle, ChevronRight, Clock, Stethoscope } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { VisitStatusBadge } from "@/components/visit-status-badge";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { requireStaff } from "@/lib/auth/session";
import { listExamQueue, type ExamQueueRow } from "@/lib/db/medical-records";
import { PET_SPECIES_LABEL, type PetSpecies } from "@/lib/domain/patient";
import { todayWib } from "@/lib/domain/scheduling";
import { serviceModule } from "@/lib/domain/visit-transfer";
import type { VisitStatus } from "@/lib/domain/visit-status";
import { cn } from "@/lib/utils";
import { EXAM_ROLES, NoAccess } from "./ui";

export const instant = false;

const GROUPS: { status: VisitStatus; title: string; empty: string }[] = [
  { status: "in_exam", title: "Sedang diperiksa", empty: "Tidak ada pasien di ruang periksa." },
  { status: "treatment", title: "Tindakan", empty: "Tidak ada pasien dalam tindakan." },
  { status: "triaged", title: "Siap diperiksa", empty: "Belum ada pasien yang selesai triase." },
];

function waitLabel(iso: string | null): string {
  if (!iso) return "—";
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  return minutes < 60 ? `${minutes} mnt` : `${Math.floor(minutes / 60)} j ${minutes % 60} m`;
}

function ExamRow({ row }: { row: ExamQueueRow }) {
  return (
    <li>
      <Link
        href={`/admin/pemeriksaan/${row.id}`}
        className={cn(
          "hover:bg-muted/60 flex items-center gap-4 px-4 py-3 transition-colors",
          row.priority && "bg-danger/5",
        )}
      >
        <span
          className={cn(
            "font-heading tabular bg-secondary grid size-11 shrink-0 place-items-center rounded-xl text-base font-semibold",
            row.priority && "bg-danger/10 text-danger",
          )}
        >
          {String(row.queue_number).padStart(2, "0")}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-semibold">{row.pet_name}</span>
            <span className="text-muted-foreground text-xs">
              {PET_SPECIES_LABEL[row.species as PetSpecies] ?? row.species}
            </span>
            {row.priority && (
              <Badge variant="destructive">
                <AlertTriangle className="size-3" />
                Darurat
              </Badge>
            )}
          </span>
          <span className="text-muted-foreground block truncate text-sm">
            {row.chief_complaint ? `“${row.chief_complaint}”` : "Tanpa keluhan tercatat"}
          </span>
          <span className="text-muted-foreground mt-0.5 flex flex-wrap gap-x-3 text-xs">
            <span>{row.client_name}</span>
            <span className="inline-flex items-center gap-1">
              <Stethoscope className="size-3" />
              {row.doctor_name ?? "Dokter belum ditentukan"}
            </span>
            <span className="tabular inline-flex items-center gap-1">
              <Clock className="size-3" />
              {waitLabel(row.checked_in_at)}
            </span>
          </span>
        </span>
        <VisitStatusBadge status={row.status as VisitStatus} />
        <ChevronRight className="text-muted-foreground size-4 shrink-0" />
      </Link>
    </li>
  );
}

export default async function PemeriksaanPage() {
  await connection();
  const staff = await requireStaff();
  if (!EXAM_ROLES.includes(staff.role)) return <NoAccess />;

  // Layanan non-klinis (grooming, penitipan, dst.) dipindah ke modulnya, bukan diperiksa.
  const rows = (await listExamQueue(todayWib())).filter((row) => !serviceModule(row.service_category));

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <PageHeader title="Pemeriksaan" description="Pasien hari ini yang sudah triase dan siap ditangani dokter." />

      {GROUPS.map((group) => {
        const items = rows
          .filter((row) => row.status === group.status)
          .sort((a, b) => Number(b.priority) - Number(a.priority) || a.queue_number - b.queue_number);
        return (
          <section key={group.status} aria-label={group.title}>
            <h2 className="font-heading mb-2 flex items-center gap-2 text-base font-semibold">
              {group.title}
              <Badge variant="secondary">{items.length}</Badge>
            </h2>
            <Card className="gap-0 py-0">
              {items.length === 0 ? (
                <p className="text-muted-foreground px-4 py-6 text-center text-sm">{group.empty}</p>
              ) : (
                <ul className="divide-y">
                  {items.map((row) => (
                    <ExamRow key={row.id} row={row} />
                  ))}
                </ul>
              )}
            </Card>
          </section>
        );
      })}
    </div>
  );
}
