import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ImageUp,
  Mail,
  MapPin,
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

function RecordBlock({ record }: { record: PetMedicalHistoryRecord }) {
  const soap = [
    ["Subjektif", record.subjective],
    ["Objektif", record.objective],
    ["Asesmen", record.assessment],
    ["Rencana", record.plan],
  ].filter(([, value]) => value) as [string, string][];

  return (
    <div className="bg-muted/30 rounded-lg p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground text-xs">
          {stamp(record.created_at)}
        </p>
        {(record.superseded_at || record.superseded_by) && (
          <Badge variant="outline">Digantikan</Badge>
        )}
      </div>
      <dl className="mt-2 space-y-1.5">
        {soap.map(([label, value]) => (
          <div key={label}>
            <dt className="text-muted-foreground text-xs">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {record.diagnoses.length > 0 && (
        <div className="mt-2">
          <p className="text-muted-foreground text-xs">Diagnosis</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {record.diagnoses.map((diagnosis) => (
              <Badge
                key={diagnosis.id}
                variant={diagnosis.is_primary ? "default" : "secondary"}
              >
                {diagnosis.name}
                {diagnosis.code ? ` (${diagnosis.code})` : ""}
              </Badge>
            ))}
          </div>
        </div>
      )}
      {record.treatments.length > 0 && (
        <div className="mt-2">
          <p className="text-muted-foreground text-xs">Tindakan</p>
          <ul className="mt-1 list-inside list-disc">
            {record.treatments.map((treatment) => (
              <li key={treatment.id}>
                {treatment.name}
                {treatment.notes ? ` — ${treatment.notes}` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function VisitHistory({ visit }: { visit: PetMedicalHistory }) {
  return (
    <div className="rounded-xl border p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium">
            {stamp(visit.scheduled_at ?? visit.created_at)}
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
        <div className="mt-3 space-y-3">
          {visit.records.map((record) => (
            <RecordBlock key={record.id} record={record} />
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
  const showUnavailable =
    historyUnavailable ||
    (["admin"].includes(staff.role) && recordCount === 0);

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
                <VisitHistory key={visit.visit_id} visit={visit} />
              ))
            )}
          </CardContent>
        </Card>
      ) : (
        <p className="text-muted-foreground text-sm">
          Riwayat medis hanya dapat dilihat oleh dokter, paramedis, admin, dan
          owner.
        </p>
      )}
    </div>
  );
}
