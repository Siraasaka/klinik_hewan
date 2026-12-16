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
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmSubmit } from "@/components/confirm-submit";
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
import { archivePetAction } from "../../actions";
import { FormSheet } from "@/components/form-sheet";
import { BackLink } from "@/components/back-link";
import { RecordDetailSheet } from "./record-sheet";
import { cn } from "@/lib/utils";

export const instant = false;

const HISTORY_ROLES: readonly StaffRole[] = ["admin", "vet", "paramedic"];
const dateFmt = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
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

const weekdayFmt = new Intl.DateTimeFormat("id-ID", { weekday: "short", timeZone: "Asia/Jakarta" });
const dayNumFmt = new Intl.DateTimeFormat("id-ID", { day: "numeric", timeZone: "Asia/Jakarta" });
const timeFmt = new Intl.DateTimeFormat("id-ID", { timeStyle: "short", timeZone: "Asia/Jakarta" });
const monthFmt = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "Asia/Jakarta" });

const DONE_STATUSES = ["completed", "paid"];
const VOID_STATUSES = ["cancelled", "no_show", "rescheduled"];

const visitDate = (visit: PetMedicalHistory) => new Date(visit.scheduled_at ?? visit.created_at);

/** Rekam medis yang berlaku: bukan revisi lama dan tidak diarsip. */
const activeRecords = (visit: PetMedicalHistory) =>
  visit.records.filter((record) => !record.superseded_at && !record.archived_at);

function recordTitle(record: PetMedicalHistoryRecord): string {
  const primary = record.diagnoses.find((dx) => dx.is_primary) ?? record.diagnoses[0];
  const text = primary?.name || record.assessment || record.subjective || record.plan || "";
  return text.split("\n")[0].trim() || "Rekam medis";
}

function initials(name: string): string {
  return name
    .replace(/^drh\.?\s*/i, "")
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-muted-foreground inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs">
      {children}
    </span>
  );
}

function VisitRow({
  visit,
  role,
  attachments,
}: {
  visit: PetMedicalHistory;
  role: StaffRole;
  attachments: Map<string, MedicalRecordAttachmentRow[]>;
}) {
  const date = visitDate(visit);
  const records = activeRecords(visit);
  const main = records[0];
  const voided = VOID_STATUSES.includes(visit.status);
  const statusLabel = VISIT_STATUS_LABEL[visit.status as VisitStatus] ?? visit.status;
  const attachmentCount = records.reduce(
    (total, record) => total + (attachments.get(record.id)?.length ?? 0),
    0,
  );
  const title = main
    ? recordTitle(main)
    : voided
      ? `Kunjungan ${statusLabel.toLowerCase()}`
      : "Rekam medis belum ditulis";

  const content = (
    <>
      <span
        className={cn(
          "w-[54px] shrink-0 overflow-hidden rounded-xl border text-center",
          voided && "opacity-60",
        )}
      >
        <span className="bg-primary text-primary-foreground block py-0.5 text-[10px] font-bold uppercase">
          {weekdayFmt.format(date)}
        </span>
        <span className="font-heading block pt-1 text-xl leading-none font-semibold">
          {dayNumFmt.format(date)}
        </span>
        <span className="text-muted-foreground block pt-0.5 pb-1 text-[11px] tabular-nums">
          {timeFmt.format(date)}
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "block",
            main ? "font-heading text-base font-semibold capitalize" : "text-muted-foreground text-sm font-medium",
          )}
        >
          {title}
        </span>
        {visit.chief_complaint && (
          <span className="text-muted-foreground mt-0.5 line-clamp-1 block text-sm">
            Keluhan: {visit.chief_complaint}
          </span>
        )}
        <span className="mt-1.5 flex flex-wrap gap-1.5">
          {visit.doctor_name && (
            <Chip>
              <span className="bg-accent text-primary -ml-1.5 grid size-5 place-items-center rounded-full text-[10px] font-bold">
                {initials(visit.doctor_name)}
              </span>
              {visit.doctor_name}
            </Chip>
          )}
          {visit.medical_record_number && (
            <Chip>
              <span className="tabular-nums">{visit.medical_record_number}</span>
            </Chip>
          )}
          {attachmentCount > 0 && (
            <Chip>
              <Paperclip className="size-3" aria-hidden="true" />
              {attachmentCount} lampiran
            </Chip>
          )}
          {records.length > 1 && <Chip>+{records.length - 1} catatan lain</Chip>}
        </span>
      </span>
      <span
        className={cn(
          "inline-flex shrink-0 items-center gap-1.5 self-start rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap sm:self-center",
          DONE_STATUSES.includes(visit.status)
            ? "bg-success/10 text-success"
            : voided
              ? "bg-muted text-muted-foreground"
              : "bg-info/10 text-info",
        )}
      >
        <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
        {statusLabel}
      </span>
      <ChevronRight
        className={cn("text-muted-foreground size-4 shrink-0 self-center", !main && "invisible")}
        aria-hidden="true"
      />
    </>
  );
  const rowClass = "flex w-full items-start gap-4 border-t px-5 py-4 text-left sm:items-center";

  if (!main) return <div className={rowClass}>{content}</div>;
  return (
    <RecordDetailSheet
      record={{ ...main, author_name: null }}
      diagnoses={main.diagnoses}
      treatments={main.treatments}
      attachments={attachments.get(main.id) ?? []}
      canAmend={["vet", "admin"].includes(role)}
      canArchive={role === "admin"}
      trigger={
        <button type="button" className={cn(rowClass, "hover:bg-muted/40 transition-colors")}>
          {content}
        </button>
      }
    />
  );
}

function VisitHistoryList({
  history,
  role,
  attachments,
}: {
  history: PetMedicalHistory[];
  role: StaffRole;
  attachments: Map<string, MedicalRecordAttachmentRow[]>;
}) {
  const months: { label: string; visits: PetMedicalHistory[] }[] = [];
  for (const visit of history) {
    const label = monthFmt.format(visitDate(visit));
    const last = months.at(-1);
    if (last?.label === label) last.visits.push(visit);
    else months.push({ label, visits: [visit] });
  }
  return months.map((month) => (
    <section key={month.label}>
      <h3 className="bg-muted/70 text-muted-foreground border-t px-5 py-2 text-xs font-bold tracking-wider uppercase">
        {month.label}
      </h3>
      {month.visits.map((visit) => (
        <VisitRow key={visit.visit_id} visit={visit} role={role} attachments={attachments} />
      ))}
    </section>
  ));
}

export default async function PetDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ riwayat?: string }>;
}) {
  const { id } = await params;
  const onlyRecords = (await searchParams).riwayat === "rm";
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
    (total, visit) => total + activeRecords(visit).length,
    0,
  );
  const shownHistory = onlyRecords
    ? history.filter((visit) => activeRecords(visit).length > 0)
    : history;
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
            <form action={archivePetAction.bind(null, pet.id)}>
              <ConfirmSubmit
                label="Arsipkan hewan"
                message={`Arsipkan ${pet.name}? Riwayat medisnya tetap tersimpan.`}
              >
                <Trash2 className="size-4" />
                <span className="hidden sm:inline">Arsipkan</span>
              </ConfirmSubmit>
            </form>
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
        <Card className="gap-0 overflow-hidden py-0">
          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
            <div>
              <h2 className="font-heading text-base font-semibold">Riwayat kunjungan</h2>
              <div className="mt-2 flex flex-wrap gap-2 text-xs">
                <span className="bg-muted text-muted-foreground rounded-lg px-3 py-1.5">
                  <b className="font-heading text-foreground mr-1 text-sm">{history.length}</b>kunjungan
                </span>
                <span className="bg-muted text-muted-foreground rounded-lg px-3 py-1.5">
                  <b className="font-heading text-foreground mr-1 text-sm">{recordCount}</b>rekam medis
                </span>
                {history[0] && (
                  <span className="bg-muted text-muted-foreground rounded-lg px-3 py-1.5">
                    Terakhir{" "}
                    <b className="text-foreground">{dateFmt.format(visitDate(history[0]))}</b>
                  </span>
                )}
              </div>
            </div>
            <nav aria-label="Filter riwayat" className="bg-muted inline-flex gap-0.5 rounded-xl p-1 text-xs font-semibold">
              {[
                { label: "Semua", href: `/admin/pasien/hewan/${id}`, on: !onlyRecords },
                { label: "Ada rekam medis", href: `/admin/pasien/hewan/${id}?riwayat=rm`, on: onlyRecords },
              ].map((option) => (
                <Link
                  key={option.label}
                  href={option.href}
                  scroll={false}
                  replace
                  aria-current={option.on ? "page" : undefined}
                  className={cn(
                    "rounded-lg px-3 py-1.5 transition-colors",
                    option.on ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {option.label}
                </Link>
              ))}
            </nav>
          </div>
          {showUnavailable ? (
            <p className="text-muted-foreground border-t px-5 py-8 text-center text-sm">
              Riwayat rekam medis belum tersedia untuk peran ini.
            </p>
          ) : shownHistory.length === 0 ? (
            <p className="text-muted-foreground border-t px-5 py-8 text-center text-sm">
              {onlyRecords ? "Belum ada kunjungan dengan rekam medis." : "Belum ada kunjungan tercatat."}
            </p>
          ) : (
            <VisitHistoryList history={shownHistory} role={staff.role} attachments={attachments} />
          )}
        </Card>
      ) : (
        <p className="text-muted-foreground text-sm">
          Riwayat medis hanya dapat dilihat oleh dokter, paramedis, dan admin.
        </p>
      )}
    </div>
  );
}
