import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  ImageUp,
  Mail,
  MapPin,
  Paperclip,
  PawPrint,
  Phone,
  Syringe,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PetWeightCard } from "@/components/pet-weight-card";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireStaff } from "@/lib/auth/session";
import {
  getOwnerWithPets,
  getPetById,
  getProfilePhotoUrl,
  type PetWithWarnings,
} from "@/lib/db/patients";
import {
  listPetWeights,
  type PetWeightEntry,
} from "@/lib/db/pet-weights";
import {
  listMedicalHistoryByPet,
  type PetMedicalHistory,
  type PetMedicalHistoryRecord,
} from "@/lib/db/medical-records";
import {
  listAttachmentsByRecordIds,
  type MedicalRecordAttachmentRow,
} from "@/lib/db/medical-record-attachments";
import {
  ALLERGY_SEVERITY_LABEL,
  idSchema,
  PET_SEX_LABEL,
  PET_SPECIES_LABEL,
  petAgeLabel,
  type AllergySeverity,
  type PetSex,
  type PetSpecies,
} from "@/lib/domain/patient";
import { VISIT_STATUS_LABEL, type VisitStatus } from "@/lib/domain/visit-status";
import type { StaffRole } from "@/lib/nav";
import { PetEditSheet } from "./edit-sheet";
import { ProfilePhotoForm } from "../../photo-form";
import { FormSheet } from "@/components/form-sheet";
import { BackLink } from "@/components/back-link";
import { RecordDetailSheet } from "./record-sheet";

export const instant = false;

const HISTORY_ROLES: readonly StaffRole[] = ["admin", "vet", "paramedic"];
const dateFmt = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeZone: "Asia/Jakarta",
});
const dateTimeFmt = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

const species = (value: string) =>
  PET_SPECIES_LABEL[value as PetSpecies] ?? value;
const sex = (value: string) => PET_SEX_LABEL[value as PetSex] ?? value;
const weight = (value: number | string | null) =>
  value == null
    ? "—"
    : `${Number(value).toLocaleString("id-ID", { maximumFractionDigits: 2 })} kg`;
const day = (value: string | null) =>
  value ? dateFmt.format(new Date(`${value}T00:00:00+07:00`)) : "—";
const stamp = (value: string | null) =>
  value ? dateTimeFmt.format(new Date(value)) : "—";

function RecordRow({
  record,
  role,
  attachments,
}: {
  record: PetMedicalHistoryRecord;
  role: StaffRole;
  attachments: MedicalRecordAttachmentRow[];
}) {
  const summary =
    record.assessment ||
    record.subjective ||
    record.plan ||
    record.objective ||
    "Lihat catatan rekam medis";
  const active = !record.superseded_at && !record.archived_at;
  const canAmend = ["vet", "admin"].includes(role) && active;
  const canArchive = role === "admin" && active;

  return (
    <RecordDetailSheet
      record={{ ...record, author_name: null }}
      diagnoses={record.diagnoses}
      treatments={record.treatments}
      attachments={attachments}
      canAmend={canAmend}
      canArchive={canArchive}
      trigger={
        <button
          type="button"
          className="hover:bg-muted/50 flex w-full items-start justify-between gap-3 rounded-lg border p-3 text-left transition-colors"
        >
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium">{stamp(record.created_at)}</span>
              {record.supersedes_id && <Badge variant="outline">Revisi</Badge>}
              {record.superseded_at && <Badge variant="secondary">Digantikan</Badge>}
            </span>
            <span className="text-muted-foreground mt-1 line-clamp-2 block text-sm">
              {summary}
            </span>
            <span className="text-muted-foreground mt-1 flex flex-wrap items-center gap-3 text-xs">
              <span className="text-primary font-medium">Lihat detail</span>
              {attachments.length > 0 && (
                <span className="flex items-center gap-1">
                  <Paperclip className="size-3" aria-hidden="true" />
                  {attachments.length} lampiran
                </span>
              )}
            </span>
          </span>
          <ChevronRight className="text-muted-foreground mt-1 size-4 shrink-0" aria-hidden="true" />
        </button>
      }
    />
  );
}

function VisitHistory({
  visit,
  role,
  attachments,
}: {
  visit: PetMedicalHistory;
  role: StaffRole;
  attachments: Map<string, MedicalRecordAttachmentRow[]>;
}) {
  return (
    <div className="rounded-xl border p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium">
            {stamp(visit.scheduled_at ?? visit.created_at)}
          </p>
          <p className="text-muted-foreground text-xs">
            No. RM <span className="tabular">{visit.medical_record_number ?? "—"}</span>
          </p>
          <p className="text-muted-foreground text-sm">
            {VISIT_STATUS_LABEL[visit.status as VisitStatus] ?? visit.status}
            {visit.doctor_name ? ` · ${visit.doctor_name}` : ""}
          </p>
          {visit.chief_complaint && (
            <p className="text-muted-foreground mt-1 text-sm">
              Keluhan: {visit.chief_complaint}
            </p>
          )}
        </div>
        <Badge variant="secondary">{visit.records.length} rekam medis</Badge>
      </div>
      {visit.records.length === 0 ? (
        <p className="text-muted-foreground mt-3 text-sm">
          Belum ada rekam medis pada kunjungan ini.
        </p>
      ) : (
        <div className="mt-3 space-y-2">
          {visit.records.map((record) => (
            <RecordRow
              key={record.id}
              record={record}
              role={role}
              attachments={attachments.get(record.id) ?? []}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default async function PetDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();

  await connection();
  const staff = await requireStaff();
  const pet = await getPetById(id);
  if (!pet) notFound();

  const data = await getOwnerWithPets(pet.client_id);
  if (!data) notFound();

  const petData: PetWithWarnings = data.pets.find((entry) => entry.id === id) ?? {
    ...pet,
    allergies: [],
    conditions: [],
  };
  const { owner } = data;
  const age = petAgeLabel(pet.birth_date);
  const photoUrl = await getProfilePhotoUrl(pet.photo_path);
  const severeAllergies = petData.allergies.filter(
    (allergy) => allergy.severity === "berat",
  );
  const identity: [string, string][] = [
    ["Spesies", species(pet.species)],
    ["Ras", pet.breed || "—"],
    ["Jenis kelamin", sex(pet.sex)],
    ["Umur", age ?? "—"],
    ["Berat", weight(pet.weight_kg)],
    ["Lahir", day(pet.birth_date)],
    ["Warna", pet.color || "—"],
    ["Microchip", pet.microchip || "—"],
  ];

  const canReadHistory = HISTORY_ROLES.includes(staff.role);
  let history: PetMedicalHistory[] = [];
  let historyUnavailable = false;
  if (canReadHistory) {
    try {
      history = await listMedicalHistoryByPet(id);
    } catch (error) {
      console.error("[pet.history]", error);
      historyUnavailable = true;
    }
  }
  const attachments = new Map<string, MedicalRecordAttachmentRow[]>();
  if (canReadHistory && !historyUnavailable) {
    const recordIds = history.flatMap((visit) =>
      visit.records.map((record) => record.id),
    );
    try {
      const rows = await listAttachmentsByRecordIds(recordIds);
      for (const row of rows) {
        const group = attachments.get(row.medical_record_id) ?? [];
        group.push(row);
        attachments.set(row.medical_record_id, group);
      }
    } catch (error) {
      console.error("[pet.attachments]", error);
    }
  }
  let weightEntries: PetWeightEntry[] = [];
  try {
    weightEntries = await listPetWeights(id);
  } catch (error) {
    console.error("[pet.weights]", error);
  }
  const recordCount = history.reduce(
    (total, visit) => total + visit.records.length,
    0,
  );
  const showUnavailable = historyUnavailable;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <div>
        <Button variant="ghost" size="sm" className="-ml-2 mb-2" asChild>
          <BackLink href="/admin/pasien/hewan">
            <ArrowLeft className="size-4" />
            Kembali
          </BackLink>
        </Button>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex items-center gap-3">
            {photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- signed URL bucket privat, bukan aset statis.
              <img
                src={photoUrl}
                alt={`Foto ${pet.name}`}
                className="size-14 shrink-0 rounded-full border object-cover"
              />
            ) : (
              <span className="bg-secondary grid size-14 shrink-0 place-items-center rounded-full">
                <PawPrint className="size-6" aria-hidden="true" />
              </span>
            )}
            <div>
              <h1 className="font-heading text-2xl font-semibold">{pet.name}</h1>
              <p className="text-muted-foreground mt-1">
                {species(pet.species)}
                {pet.breed ? ` · ${pet.breed}` : ""} · {sex(pet.sex)}
                {age ? ` · ${age}` : ""}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <FormSheet
              label={pet.photo_path ? "Ganti foto" : "Foto hewan"}
              title="Foto profil hewan"
              variant="outline"
              size="sm"
              icon={<ImageUp className="size-4" />}
            >
              <ProfilePhotoForm
                kind="pet"
                entityId={pet.id}
                hasPhoto={Boolean(pet.photo_path)}
              />
            </FormSheet>
            <Button variant="outline" asChild>
              <Link
                href={`/admin/vaksinasi/${pet.id}/kartu`}
                target="_blank"
                rel="noreferrer"
              >
                <Syringe className="size-4" />
                Kartu vaksin
              </Link>
            </Button>
            <PetEditSheet ownerId={owner.id} pet={pet} />
          </div>
        </div>
      </div>

      {severeAllergies.length > 0 && (
        <div
          role="alert"
          className="border-destructive/30 bg-destructive/10 text-destructive flex items-start gap-3 rounded-xl border p-4"
        >
          <AlertTriangle className="mt-0.5 size-5 shrink-0" />
          <div>
            <p className="font-semibold">Peringatan alergi berat</p>
            <p className="mt-1 text-sm">
              {severeAllergies.map((allergy) => allergy.allergen).join(" · ")}
            </p>
            <p className="mt-1 text-xs opacity-80">
              Konfirmasi ulang sebelum memberi obat atau tindakan.
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <PawPrint className="size-4" />
              Identitas hewan
            </CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              {identity.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-muted-foreground text-xs">{label}</dt>
                  <dd className="mt-0.5 font-medium">{value}</dd>
                </div>
              ))}
            </dl>
            {pet.notes && (
              <p className="text-muted-foreground mt-4 border-l-2 pl-3 text-sm">
                {pet.notes}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Klien</CardTitle>
            <CardDescription>
              Semua riwayat medis menempel pada hewan, bukan klien.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="font-medium">{owner.full_name}</p>
            <p className="flex items-center gap-2">
              <Phone className="text-muted-foreground size-4" />
              <span className="tabular">{owner.phone}</span>
            </p>
            {owner.email && (
              <p className="flex items-center gap-2">
                <Mail className="text-muted-foreground size-4" />
                {owner.email}
              </p>
            )}
            {owner.address && (
              <p className="flex items-start gap-2">
                <MapPin className="text-muted-foreground mt-0.5 size-4 shrink-0" />
                {owner.address}
              </p>
            )}
            <Button variant="outline" size="sm" asChild>
              <Link href={`/admin/pasien/klien/${owner.id}`}>
                Buka detail klien
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      <PetWeightCard entries={weightEntries} />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Alergi & kondisi aktif</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
              Alergi
            </p>
            {petData.allergies.length === 0 ? (
              <p className="text-muted-foreground mt-2 text-sm">
                Tidak ada alergi tercatat.
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {petData.allergies.map((allergy) => (
                  <Badge
                    key={allergy.id}
                    variant={
                      allergy.severity === "berat" ? "destructive" : "outline"
                    }
                  >
                    {allergy.allergen} ·{" "}
                    {ALLERGY_SEVERITY_LABEL[
                      allergy.severity as AllergySeverity
                    ] ?? allergy.severity}
                  </Badge>
                ))}
              </div>
            )}
          </div>
          <div>
            <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
              Kondisi kronis
            </p>
            {petData.conditions.length === 0 ? (
              <p className="text-muted-foreground mt-2 text-sm">
                Tidak ada kondisi kronis tercatat.
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {petData.conditions.map((condition) => (
                  <Badge key={condition.id} variant="secondary">
                    {condition.name}
                    {condition.diagnosed_on
                      ? ` · ${day(condition.diagnosed_on)}`
                      : ""}
                  </Badge>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {canReadHistory ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Riwayat kunjungan & rekam medis
            </CardTitle>
            <CardDescription>
              {history.length} kunjungan · {recordCount} rekam medis
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {showUnavailable ? (
              <p className="text-muted-foreground text-sm">
                Riwayat rekam medis belum tersedia untuk peran ini.
              </p>
            ) : history.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                Belum ada kunjungan tercatat.
              </p>
            ) : (
              history.map((visit) => (
                <VisitHistory
                  key={visit.visit_id}
                  visit={visit}
                  role={staff.role}
                  attachments={attachments}
                />
              ))
            )}
          </CardContent>
        </Card>
      ) : (
        <p className="text-muted-foreground text-sm">
          Riwayat medis hanya dapat dilihat oleh dokter, paramedis, dan admin.
        </p>
      )}
    </div>
  );
}
