import { connection } from "next/server";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, Check, FileText, HeartPulse, Pill, Stethoscope } from "lucide-react";
import { VisitStatusBadge } from "@/components/visit-status-badge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TransitionForm } from "@/components/visit-transition-form";
import { requireStaff } from "@/lib/auth/session";
import {
  getActiveAllergies,
  getLatestVitals,
  getVisitForMedicalRecord,
  listDiagnosesByRecord,
  listMedicalRecordsByVisit,
  listTreatmentsByRecord,
  type MedicalRecordRow,
  type VitalsRow,
} from "@/lib/db/medical-records";
import { listAttachmentsByRecordIds } from "@/lib/db/medical-record-attachments";
import {
  getPetForPrescription,
  listActiveDrugs,
  listPrescriptionItems,
  listPrescriptionsByVisit,
} from "@/lib/db/prescriptions";
import { getSevereAllergens } from "@/lib/domain/medical-record";
import { canAttachDuringVisit, canUploadAttachment } from "@/lib/domain/medical-record-attachment";
import { PET_SEX_LABEL, PET_SPECIES_LABEL, type PetSex, type PetSpecies } from "@/lib/domain/patient";
import { availableTransitions } from "@/lib/domain/queue";
import type { VisitStatus } from "@/lib/domain/visit-status";
import type { StaffRole } from "@/lib/nav";
import { cn } from "@/lib/utils";
import {
  MedicalRecordCard,
  PrescriptionCard,
  PrescriptionForm,
  SevereAllergyBanner,
  SoapForm,
} from "../../medis/forms";
import { EXAM_ROLES, NoAccess } from "../ui";
import { BackLink } from "@/components/back-link";

export const instant = false;

/** Peran yang boleh menulis SOAP, diagnosis, resep & approve dosis (ADR 0009). */
const MEDICAL_WRITERS: readonly StaffRole[] = ["admin", "vet"];

/** Peran yang boleh menulis tindakan. */
const TREATMENT_WRITERS: readonly StaffRole[] = ["admin", "vet", "paramedic"];

/** Peran yang boleh menyerahkan obat (dispense tetap dokter/paramedis). */
const DISPENSE_ROLES: readonly StaffRole[] = ["vet", "paramedic"];

/** Hanya langkah maju; batal & lompat darurat tetap di antrean. */
const CLINICAL_LABELS: Partial<Record<VisitStatus, string>> = {
  in_exam: "Mulai periksa",
  treatment: "Lanjut ke tindakan",
  awaiting_payment: "Selesai periksa",
};

const STEPS: { status: VisitStatus; label: string }[] = [
  { status: "triaged", label: "Triase" },
  { status: "in_exam", label: "Diperiksa" },
  { status: "treatment", label: "Tindakan" },
  { status: "awaiting_payment", label: "Selesai" },
];

function stepIndex(status: VisitStatus): number {
  if (status === "checked_in") return -1;
  const index = STEPS.findIndex((step) => step.status === status);
  return index === -1 ? STEPS.length : index;
}

function ageLabel(birthDate: string | null): string | null {
  if (!birthDate) return null;
  const birth = new Date(birthDate);
  const now = new Date();
  let months = (now.getFullYear() - birth.getFullYear()) * 12 + now.getMonth() - birth.getMonth();
  if (now.getDate() < birth.getDate()) months -= 1;
  if (months < 0) return null;
  if (months < 12) return `${months} bln`;
  return `${Math.floor(months / 12)} th${months % 12 ? ` ${months % 12} bln` : ""}`;
}

async function loadRecordDetails(records: MedicalRecordRow[]) {
  const [diagnoses, treatments, attachments] = await Promise.all([
    Promise.all(records.map(async (r) => [r.id, await listDiagnosesByRecord(r.id)] as const)),
    Promise.all(records.map(async (r) => [r.id, await listTreatmentsByRecord(r.id)] as const)),
    listAttachmentsByRecordIds(records.map((r) => r.id)),
  ]);
  const attachmentsMap = Object.fromEntries(
    records.map((r) => [r.id, attachments.filter((a) => a.medical_record_id === r.id)]),
  );
  return {
    diagnosesMap: Object.fromEntries(diagnoses),
    treatmentsMap: Object.fromEntries(treatments),
    attachmentsMap,
  };
}

function Stepper({ status }: { status: VisitStatus }) {
  const current = stepIndex(status);
  return (
    <ol className="flex items-center gap-1.5 text-xs" aria-label="Tahap pemeriksaan">
      {STEPS.map((step, index) => {
        const done = index < current;
        const active = index === current;
        return (
          <li key={step.status} className="flex flex-1 items-center gap-1.5">
            <span
              className={cn(
                "grid size-6 shrink-0 place-items-center rounded-full border text-[11px] font-semibold",
                done && "bg-primary border-primary text-primary-foreground",
                active && "border-primary text-primary ring-primary/20 ring-4",
                !done && !active && "text-muted-foreground",
              )}
            >
              {done ? <Check className="size-3.5" /> : index + 1}
            </span>
            <span className={cn("hidden sm:inline", active ? "font-semibold" : "text-muted-foreground")}>
              {step.label}
            </span>
            {index < STEPS.length - 1 && (
              <span className={cn("h-px flex-1", done ? "bg-primary" : "bg-border")} />
            )}
          </li>
        );
      })}
    </ol>
  );
}

const VITALS: { key: keyof VitalsRow; label: string; unit: string }[] = [
  { key: "temperature_c", label: "Suhu", unit: "°C" },
  { key: "heart_rate", label: "Jantung", unit: "bpm" },
  { key: "respiratory_rate", label: "Napas", unit: "/mnt" },
  { key: "weight_kg", label: "Berat", unit: "kg" },
  { key: "body_condition_score", label: "BCS", unit: "/9" },
  { key: "capillary_refill_time", label: "CRT", unit: "dtk" },
  { key: "pain_score", label: "Nyeri", unit: "/4" },
  { key: "mucous_membrane", label: "Mukosa", unit: "" },
];

function VitalsCard({ vitals }: { vitals: VitalsRow | null }) {
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <HeartPulse className="size-4" />
          Tanda vital
        </CardTitle>
      </CardHeader>
      <CardContent>
        {!vitals ? (
          <p className="text-muted-foreground text-sm">Belum ada tanda vital.</p>
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-2">
              {VITALS.map(({ key, label, unit }) => {
                const value = vitals[key];
                if (value === null || value === "") return null;
                return (
                  <div key={key} className="bg-muted/50 rounded-lg px-3 py-2">
                    <dt className="text-muted-foreground text-[11px] font-medium tracking-wide uppercase">
                      {label}
                    </dt>
                    <dd className="tabular font-heading text-lg leading-tight font-semibold">
                      {String(value)}
                      {unit && <span className="text-muted-foreground ml-0.5 text-xs font-normal">{unit}</span>}
                    </dd>
                  </div>
                );
              })}
            </dl>
            {vitals.notes && <p className="text-muted-foreground mt-3 text-sm">{vitals.notes}</p>}
          </>
        )}
      </CardContent>
    </Card>
  );
}

export default async function RuangPeriksaPage({ params }: { params: Promise<{ visitId: string }> }) {
  await connection();
  const staff = await requireStaff();
  if (!EXAM_ROLES.includes(staff.role)) return <NoAccess />;

  const { visitId } = await params;
  const visit = await getVisitForMedicalRecord(visitId);
  if (!visit) notFound();

  const recordsPromise = listMedicalRecordsByVisit(visitId);
  const [records, { diagnosesMap, treatmentsMap, attachmentsMap }, vitals, allergies, prescriptions, drugs, petForRx] =
    await Promise.all([
      recordsPromise,
      recordsPromise.then(loadRecordDetails),
      getLatestVitals(visitId),
      getActiveAllergies(visit.pet_id),
      listPrescriptionsByVisit(visitId).then((list) =>
        Promise.all(list.map(async (rx) => ({ ...rx, items: await listPrescriptionItems(rx.id) }))),
      ),
      listActiveDrugs(),
      getPetForPrescription(visit.pet_id),
    ]);

  const status = visit.status as VisitStatus;
  const canWrite = MEDICAL_WRITERS.includes(staff.role);
  const canTreat = TREATMENT_WRITERS.includes(staff.role);
  const canDispense = DISPENSE_ROLES.includes(staff.role);
  const canAttach = canUploadAttachment(staff.role);
  const pet = visit.pet;
  const petName = pet?.name ?? "Hewan";
  const allergenNames = allergies.map((allergy) => allergy.allergen);
  const severeAllergens = getSevereAllergens(allergies);
  const latestRecord = records.at(-1) ?? null;
  const transitions = availableTransitions(status, staff.role, visit.priority).filter(
    (to) => to in CLINICAL_LABELS,
  );
  const petMeta = [
    pet ? (PET_SPECIES_LABEL[pet.species as PetSpecies] ?? pet.species) : null,
    pet?.breed,
    pet?.sex ? (PET_SEX_LABEL[pet.sex as PetSex] ?? pet.sex) : null,
    ageLabel(pet?.birth_date ?? null),
  ].filter(Boolean);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5">
      <BackLink
        href="/admin/pemeriksaan"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" />
        Kembali
      </BackLink>

      {/* Kepala pasien: identitas, tahap, dan langkah berikutnya. */}
      <Card className={cn("gap-0 overflow-hidden py-0", visit.priority && "border-danger/40")}>
        <div className={cn("h-1", visit.priority ? "bg-danger" : "bg-primary")} />
        <div className="flex flex-wrap items-start gap-5 px-5 py-5">
          {visit.queue_number !== null && (
            <span
              className={cn(
                "font-heading tabular grid size-16 shrink-0 place-items-center rounded-2xl text-3xl font-bold tracking-tighter",
                visit.priority ? "bg-danger/10 text-danger" : "bg-accent text-accent-foreground",
              )}
            >
              {String(visit.queue_number).padStart(2, "0")}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-2xl font-semibold">{petName}</h1>
              {visit.priority && (
                <Badge variant="destructive">
                  <AlertTriangle className="size-3" />
                  Darurat
                </Badge>
              )}
              <VisitStatusBadge status={status} />
            </div>
            {petMeta.length > 0 && <p className="text-muted-foreground text-sm">{petMeta.join(" · ")}</p>}
            <p className="text-muted-foreground mt-1 text-sm">
              {pet?.client?.full_name ?? "—"}
              {pet?.client?.phone && <span className="tabular"> · {pet.client.phone}</span>}
            </p>
            <p className="text-muted-foreground mt-1 text-xs">
              No. RM <span className="tabular">{visit.medical_record_number ?? "belum terbit"}</span>
            </p>
            <p className="text-muted-foreground mt-1 flex flex-wrap gap-x-4 text-xs">
              <span className="inline-flex items-center gap-1.5">
                <Stethoscope className="size-3.5" />
                {visit.doctor?.full_name ?? "Dokter belum ditentukan"}
              </span>
              {visit.service?.name && <span>{visit.service.name}</span>}
            </p>
          </div>
        </div>

        {visit.chief_complaint && (
          <p className="border-t px-5 py-3 text-[15px] font-medium">“{visit.chief_complaint}”</p>
        )}

        <div className="flex flex-col gap-4 border-t px-5 py-4 lg:flex-row lg:items-center">
          <div className="min-w-0 flex-1">
            <Stepper status={status} />
          </div>
          {transitions.length > 0 && (
            <TransitionForm
              visitId={visitId}
              transitions={transitions}
              priority={visit.priority}
              labels={CLINICAL_LABELS}
              size="default"
              className="w-auto lg:justify-end"
            />
          )}
        </div>
      </Card>

      {severeAllergens.length > 0 && <SevereAllergyBanner allergens={severeAllergens} />}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <aside className="space-y-5 xl:order-2">
          <VitalsCard vitals={vitals} />
          {allergenNames.length > 0 && (
            <Card className="gap-3">
              <CardHeader>
                <CardTitle className="text-base">Alergi</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-1.5">
                {allergies.map((allergy) => (
                  <Badge
                    key={allergy.id}
                    variant={allergy.severity === "berat" ? "destructive" : "outline"}
                  >
                    {allergy.allergen}
                  </Badge>
                ))}
              </CardContent>
            </Card>
          )}
        </aside>

        <div className="min-w-0 space-y-5 xl:order-1">
          {canWrite && (
            <SoapForm
              visitId={visitId}
              petName={petName}
              currentRecordId={latestRecord?.id}
              isRevision={!!latestRecord}
            />
          )}

          {prescriptions.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Pill className="size-4" />
                  Resep
                  <Badge variant="secondary">{prescriptions.length}</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {prescriptions.map((rx) => (
                  <PrescriptionCard
                    key={rx.id}
                    prescription={rx}
                    items={rx.items}
                    drugs={drugs}
                    petWeightKg={petForRx?.weight_kg ?? null}
                    allergens={allergenNames}
                    canWrite={canWrite}
                    canDispense={canDispense}
                  />
                ))}
              </CardContent>
            </Card>
          ) : (
            canWrite && <PrescriptionForm visitId={visitId} petName={petName} />
          )}

          {records.length > 0 ? (
            <section className="space-y-3" aria-label="Catatan medis kunjungan ini">
              <h2 className="font-heading flex items-center gap-2 text-base font-semibold">
                <FileText className="size-4" />
                Catatan medis
                <Badge variant="secondary">{records.length}</Badge>
              </h2>
              {[...records].reverse().map((record, idx) => (
                <MedicalRecordCard
                  key={record.id}
                  record={record}
                  recordIndex={records.length - 1 - idx}
                  diagnoses={diagnosesMap[record.id] ?? []}
                  treatments={treatmentsMap[record.id] ?? []}
                  allergens={allergenNames}
                  canWrite={canWrite}
                  canWriteClinical={canTreat}
                  attachments={attachmentsMap[record.id] ?? []}
                  canUploadAttachments={
                    canAttach &&
                    canAttachDuringVisit(status) &&
                    record.superseded_at === null &&
                    record.archived_at === null
                  }
                  canArchiveAttachments={staff.role === "admin"}
                />
              ))}
            </section>
          ) : (
            !canWrite && (
              <Card>
                <CardContent className="py-10 text-center">
                  <FileText className="text-muted-foreground/50 mx-auto size-10" />
                  <p className="text-muted-foreground mt-3 text-sm">Belum ada catatan medis.</p>
                </CardContent>
              </Card>
            )
          )}
        </div>
      </div>
    </div>
  );
}
