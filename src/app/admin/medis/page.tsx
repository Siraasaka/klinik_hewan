import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Search, Stethoscope, FileText, ShieldAlert, Pill } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TransitionForm } from "@/components/visit-transition-form";
import { requireStaff } from "@/lib/auth/session";
import { listQueueRows } from "@/lib/db/queue";
import { getPetById } from "@/lib/db/patients";
import {
  getActiveAllergies,
  getVisitForMedicalRecord,
  listDiagnosesByRecord,
  listMedicalRecordsByVisit,
  listTreatmentsByRecord,
  type DiagnosisRow,
  type MedicalRecordRow,
  type TreatmentRow,
} from "@/lib/db/medical-records";
import {
  getPetForPrescription,
  listActiveDrugs,
  listPrescriptionItems,
  listPrescriptionsByVisit,
} from "@/lib/db/prescriptions";
import { todayWib } from "@/lib/domain/scheduling";
import { availableTransitions, sortQueue } from "@/lib/domain/queue";
import { getSevereAllergens } from "@/lib/domain/medical-record";
import { VISIT_STATUS_LABEL, type VisitStatus } from "@/lib/domain/visit-status";
import { cn } from "@/lib/utils";
import type { StaffRole } from "@/lib/nav";
import {
  MedicalRecordCard,
  PrescriptionCard,
  PrescriptionForm,
  SevereAllergyBanner,
  SoapForm,
} from "./forms";

export const instant = false;

/** Peran yang boleh membuka rekam medis — sejalan dengan policy RLS baca. */
const READ_ROLES: readonly StaffRole[] = ["admin", "vet", "paramedic"];
/** Peran yang boleh menulis catatan klinis (bukan sekadar membaca). */
const CLINICAL_ROLES: readonly StaffRole[] = ["vet", "paramedic"];
/**
 * Label tombol klinis di halaman periksa, per status TUJUAN. Difilter dari
 * `availableTransitions` — hanya langkah maju; "Batal" dan lompatan darurat
 * tetap ditangani halaman antrean.
 */
const CLINICAL_LABELS: Partial<Record<VisitStatus, string>> = {
  in_exam: "Mulai periksa",
  treatment: "Lanjut ke tindakan",
  awaiting_payment: "Selesai periksa",
};

async function loadRecordDetails(records: MedicalRecordRow[]): Promise<{
  diagnosesMap: Record<string, DiagnosisRow[]>;
  treatmentsMap: Record<string, TreatmentRow[]>;
}> {
  const [diagnoses, treatments] = await Promise.all([
    Promise.all(records.map(async (record) => [record.id, await listDiagnosesByRecord(record.id)] as const)),
    Promise.all(records.map(async (record) => [record.id, await listTreatmentsByRecord(record.id)] as const)),
  ]);

  return {
    diagnosesMap: Object.fromEntries(diagnoses),
    treatmentsMap: Object.fromEntries(treatments),
  };
}

function NoAccessNotice() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <h1 className="font-heading text-2xl font-semibold">Rekam Medis</h1>
      <Card className="border-warning/40 bg-warning/5">
        <CardContent className="space-y-2 py-10 text-center">
          <ShieldAlert className="mx-auto size-10 text-warning" aria-hidden="true" />
          <p className="font-medium">Akses terbatas</p>
          <p className="text-muted-foreground text-sm">
            Rekam medis hanya dapat dibuka oleh owner, admin, dokter, dan
            paramedis.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function QueueSelectPage({
  searchParams,
}: {
  searchParams: Promise<{ visit_id?: string; date?: string }>;
}) {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <h1 className="font-heading text-2xl font-semibold">Rekam medis</h1>
      <p className="text-muted-foreground">Pilih pasien dari antrean hari ini untuk menulis catatan periksa.</p>

      <QueueList searchParams={searchParams} />
    </div>
  );
}

async function QueueList({
  searchParams,
}: {
  searchParams: Promise<{ visit_id?: string; date?: string }>;
}) {
  const { visit_id, date } = await searchParams;
  const queueDate = date || todayWib();
  const rows = await listQueueRows(queueDate);
  const sorted = sortQueue(rows);

  if (sorted.length === 0) {
    return (
      <Card>
        <CardContent className="py-10 text-center">
          <p className="text-muted-foreground">Belum ada pasien di antrean hari ini.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Search className="size-4" />
          Antrean hari ini
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="pb-2 pr-4 w-14">No</th>
                <th className="pb-2 pr-4">Hewan & Klien</th>
                <th className="pb-2 pr-4 hidden md:table-cell">Dokter</th>
                <th className="pb-2 pr-4">Status</th>
                <th className="pb-2 pr-4 hidden sm:table-cell">Menunggu</th>
                <th className="pb-2 pr-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((row) => {
                const status = row.status as VisitStatus;
                const isActive = ["triaged", "in_exam", "treatment", "awaiting_payment", "paid", "completed"].includes(status);
                return (
                  <tr key={row.id} className={cn("border-t", row.priority && "bg-danger/5", visit_id === row.id && "bg-primary/5")}>
                    <td className="py-3 pr-4 tabular text-muted-foreground">
                      {String(row.queue_number).padStart(2, "0")}
                      {row.priority && <Badge variant="outline" className="border-danger/40 text-danger ml-1">Darurat</Badge>}
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-medium">
                        {row.pet_name}{" "}
                        <span className="text-muted-foreground text-xs">· {row.species}</span>
                      </p>
                      <p className="text-muted-foreground text-xs">
                        {row.client_name} · <span className="tabular">{row.client_phone}</span>
                      </p>
                      {row.chief_complaint && (
                        <p className="text-muted-foreground mt-1 max-w-64 text-xs">{row.chief_complaint}</p>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-muted-foreground hidden md:table-cell">
                      {row.doctor_name ?? "—"}
                    </td>
                    <td className="py-3 pr-4">
                      <span className={cn(
                        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
                        status === "checked_in" && "bg-warning/10 text-warning",
                        status === "triaged" && "bg-info/10 text-info",
                        status === "in_exam" && "bg-primary/10 text-primary",
                        status === "treatment" && "bg-accent text-accent-foreground",
                        status === "awaiting_payment" && "bg-warning/10 text-warning",
                        status === "paid" && "bg-success/10 text-success",
                        status === "completed" && "bg-success/10 text-success",
                      )}>
                        {VISIT_STATUS_LABEL[status] ?? status}
                      </span>
                    </td>
                    <td className="py-3 pr-4 tabular text-muted-foreground hidden sm:table-cell">
                      {row.checked_in_at
                        ? (() => {
                            const minutes = Math.max(0, Math.floor((Date.now() - new Date(row.checked_in_at!).getTime()) / 60000));
                            if (minutes < 60) return `${minutes} mnt`;
                            const hours = Math.floor(minutes / 60);
                            return `${hours} j ${minutes % 60} m`;
                          })()
                        : "—"}
                    </td>
                    <td className="py-3 pr-4 text-right">
                      {isActive && (
                        <Button
                          asChild
                          size="sm"
                          variant={visit_id === row.id ? "default" : "outline"}
                        >
                          <Link href={`/admin/medis?visit_id=${row.id}&date=${queueDate}`}>
                            <FileText className="size-3.5 mr-1.5" />
                            {visit_id === row.id
                              ? "Buka"
                              : ["awaiting_payment", "paid", "completed"].includes(status)
                                ? "Lihat"
                                : "Catat"}
                          </Link>
                        </Button>
                      )}
                      {status === "checked_in" && (
                        <Link href="/admin/antrean" className="text-primary text-xs font-medium hover:underline">
                          Isi tanda vital dulu
                        </Link>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

export default async function MedisPage({
  searchParams,
}: {
  searchParams: Promise<{ visit_id?: string; date?: string }>;
}) {
  await connection();
  const staff = await requireStaff();
  const { visit_id, date } = await searchParams;

  if (!READ_ROLES.includes(staff.role)) {
    return <NoAccessNotice />;
  }

  if (!visit_id) {
    return <QueueSelectPage searchParams={searchParams} />;
  }

  const queueDate = date || todayWib();
  const visit = await getVisitForMedicalRecord(visit_id);

  if (!visit) {
    notFound();
  }

  // Detail rekam medis dan item resep dirantai langsung ke query induknya,
  // jadi keduanya jalan bersamaan (2 tahap roundtrip, bukan 3).
  const recordsPromise = listMedicalRecordsByVisit(visit_id);
  const [records, { diagnosesMap, treatmentsMap }, pet, allergies, prescriptionsWithItems, drugs, petForRx] =
    await Promise.all([
      recordsPromise,
      recordsPromise.then(loadRecordDetails),
      getPetById(visit.pet_id),
      getActiveAllergies(visit.pet_id),
      listPrescriptionsByVisit(visit_id).then((prescriptions) =>
        Promise.all(
          prescriptions.map(async (rx) => ({ ...rx, items: await listPrescriptionItems(rx.id) })),
        ),
      ),
      listActiveDrugs(),
      getPetForPrescription(visit.pet_id),
    ]);

  const canWrite = staff.role === "vet";
  const canWriteClinical = CLINICAL_ROLES.includes(staff.role);
  const petName = pet?.name ?? "Hewan";
  const severeAllergens = getSevereAllergens(allergies);
  const allergenNames = allergies.map((allergy) => allergy.allergen);
  const latestRecord = records.length > 0 ? records[records.length - 1] : null;
  const visitStatus = visit.status as VisitStatus;
  const petWeightKg = petForRx?.weight_kg ?? null;
  // Hanya langkah maju yang berlabel; treatment → in_exam (mundur) dibuang oleh
  // filter label, "Batal" tidak ditawarkan di halaman periksa.
  const clinicalTransitions = availableTransitions(
    visitStatus,
    staff.role,
    visit.priority,
  ).filter((to) => to in CLINICAL_LABELS);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Button variant="ghost" size="sm" asChild className="-ml-2 mb-2">
            <Link href={`/admin/medis?date=${queueDate}`}>
              <Search className="size-4 mr-1.5" />
              Kembali ke daftar antrean
            </Link>
          </Button>
          <h1 className="font-heading text-2xl font-semibold">
            Rekam Medis · {petName}
          </h1>
          <p className="text-muted-foreground mt-1">
            Kunjungan: {visit_id.slice(0, 8)}… · Status:{' '}
            <span className={cn(
              "font-medium",
              visit.priority && "text-danger",
            )}>
              {VISIT_STATUS_LABEL[visitStatus] ?? visit.status}
            </span>
            {visit.priority && <Badge className="ml-2 bg-danger text-white">Darurat</Badge>}
          </p>
        </div>
      </div>

      {severeAllergens.length > 0 && (
        <SevereAllergyBanner allergens={severeAllergens} />
      )}

      {/* Langkah klinis maju: mulai periksa → tindakan → selesai periksa. */}
      <TransitionForm
        visitId={visit_id}
        transitions={clinicalTransitions}
        priority={visit.priority}
        labels={CLINICAL_LABELS}
        size="default"
      />

      {/* Form SOAP baru / revisi — hanya dokter. */}
      {canWrite && (
        <SoapForm
          visitId={visit_id}
          petName={petName}
          currentRecordId={latestRecord?.id}
          isRevision={!!latestRecord}
        />
      )}

      {/* Resep — dokter menulis; peran lain hanya membaca. */}
      {(prescriptionsWithItems.length > 0 || canWrite) && (
        <>
          {prescriptionsWithItems.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Pill className="size-4" />
                  Resep ({prescriptionsWithItems.length})
                </CardTitle>
                <CardDescription>
                  Status: draft → final (semua item approved) → dispensed. Hanya dokter yang boleh approve dosis.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {prescriptionsWithItems.map((rx) => (
                  <PrescriptionCard
                    key={rx.id}
                    prescription={rx}
                    items={rx.items}
                    drugs={drugs}
                    petWeightKg={petWeightKg}
                    allergens={allergenNames}
                    canWrite={canWrite}
                    canDispense={canWriteClinical}
                  />
                ))}
              </CardContent>
            </Card>
          ) : canWrite ? (
            <PrescriptionForm visitId={visit_id} petName={petName} />
          ) : null}
        </>
      )}

      {/* Riwayat rekam medis (terbaru di atas) */}
      {records.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="size-4" />
              Riwayat Rekam Medis ({records.length})
            </CardTitle>
            <CardDescription>
              Ditampilkan terbaru di atas. Revisi ditandai dengan ikon putar. Baris yang digantikan ditandai &ldquo;Digantikan&rdquo;.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {[...records].reverse().map((record, idx) => (
              <MedicalRecordCard
                key={record.id}
                record={record}
                recordIndex={records.length - 1 - idx}
                diagnoses={diagnosesMap[record.id] ?? []}
                treatments={treatmentsMap[record.id] ?? []}
                allergens={allergenNames}
                canWrite={canWrite}
                canWriteClinical={canWriteClinical}
              />
            ))}
          </CardContent>
        </Card>
      )}

      {records.length === 0 && !canWrite && (
        <Card>
          <CardContent className="py-10 text-center">
            <Stethoscope className="size-12 mx-auto text-muted-foreground/50" />
            <p className="text-muted-foreground mt-4">Belum ada rekam medis untuk kunjungan ini.</p>
            <p className="text-muted-foreground mt-2 text-sm">
              Dokter perlu mengisi catatan SOAP terlebih dahulu sebelum tindakan dapat ditambahkan.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
