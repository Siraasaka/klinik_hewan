import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import type { CSSProperties } from "react";
import { AlertTriangle, ArrowLeft, ChevronDown, MessageCircle, PawPrint, User } from "lucide-react";
import { PetWeightCard } from "@/components/pet-weight-card";
import { requireStaff } from "@/lib/auth/session";
import { getServiceColors } from "@/lib/db/agenda";
import { getActiveInvoiceByVisit } from "@/lib/db/billing";
import { listCartCatalog, listVisitCart } from "@/lib/db/cart";
import {
  getActiveAllergies,
  getLatestVitals,
  getVisitForMedicalRecord,
  listDiagnosesByRecord,
  listMedicalHistoryByPet,
  listMedicalRecordsByVisit,
  listTreatmentsByRecord,
} from "@/lib/db/medical-records";
import { listAttachmentsByRecordIds } from "@/lib/db/medical-record-attachments";
import { listDoctors, listServices } from "@/lib/db/public-booking";
import { getOwnerWithPets, getProfilePhotoUrl } from "@/lib/db/patients";
import { listPetWeights } from "@/lib/db/pet-weights";
import {
  getPetForPrescription,
  listActiveDrugs,
  listPrescriptionItems,
  listPrescriptionsByVisit,
} from "@/lib/db/prescriptions";
import { textOn } from "@/lib/domain/agenda";
import { getSevereAllergens } from "@/lib/domain/medical-record";
import { canAttachDuringVisit, canUploadAttachment } from "@/lib/domain/medical-record-attachment";
import { PET_SEX_LABEL, PET_SPECIES_LABEL, type PetSex, type PetSpecies } from "@/lib/domain/patient";
import type { ServiceCategory } from "@/lib/domain/service";
import type { VisitStatus } from "@/lib/domain/visit-status";
import type { StaffRole } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { AttachmentPanel } from "../../medis/attachments";
import { MedicalRecordCard, PrescriptionCard, PrescriptionForm, SevereAllergyBanner } from "../../medis/forms";
import { EXAM_ROLES, NoAccess } from "../ui";
import { ReceptionNote, VisitFlow, VisitNotes, VitalTiles } from "./kunjungan";
import { VisitCart } from "./visit-cart";

export const instant = false;

/** Peran yang boleh menulis catatan, diagnosis, resep & approve dosis (ADR 0009). */
const MEDICAL_WRITERS: readonly StaffRole[] = ["admin", "vet"];
const TREATMENT_WRITERS: readonly StaffRole[] = ["admin", "vet", "paramedic"];
const DISPENSE_ROLES: readonly StaffRole[] = ["vet", "paramedic"];
const RECORDABLE: readonly VisitStatus[] = ["triaged", "in_exam", "treatment", "awaiting_payment", "paid", "completed"];

const TABS = [
  { key: "periksa", label: "Periksa" },
  { key: "keranjang", label: "Keranjang" },
  { key: "riwayat", label: "Riwayat" },
] as const;
type Tab = (typeof TABS)[number]["key"];

const DATE = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });

function ageLabel(birthDate: string | null): string | null {
  if (!birthDate) return null;
  const birth = new Date(birthDate);
  const now = new Date();
  let months = (now.getFullYear() - birth.getFullYear()) * 12 + now.getMonth() - birth.getMonth();
  if (now.getDate() < birth.getDate()) months -= 1;
  if (months < 0) return null;
  if (months < 12) return `${months} bulan`;
  return `${Math.floor(months / 12)} tahun`;
}

/** Nomor WA untuk wa.me: digit saja, awalan 0 jadi 62. */
function waNumber(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
}

export default async function KunjunganPage({
  params,
  searchParams,
}: {
  params: Promise<{ visitId: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  await connection();
  const staff = await requireStaff();
  if (!EXAM_ROLES.includes(staff.role)) return <NoAccess />;

  const [{ visitId }, { tab: rawTab }] = await Promise.all([params, searchParams]);
  const tab: Tab = TABS.some((t) => t.key === rawTab) ? (rawTab as Tab) : "periksa";
  const visit = await getVisitForMedicalRecord(visitId);
  if (!visit) notFound();
  const pet = visit.pet;

  const [records, vitals, allergies, weights, owner, colors, photo, services, doctors, invoice, cart, catalog] = await Promise.all([
    listMedicalRecordsByVisit(visitId),
    getLatestVitals(visitId),
    getActiveAllergies(visit.pet_id),
    listPetWeights(visit.pet_id),
    pet ? getOwnerWithPets(pet.client_id) : null,
    getServiceColors(),
    getProfilePhotoUrl(pet?.photo_path ?? null),
    listServices(),
    listDoctors(),
    getActiveInvoiceByVisit(visitId),
    listVisitCart(visitId),
    listCartCatalog(),
  ]);

  const status = visit.status as VisitStatus;
  const color = colors[(visit.service?.category as ServiceCategory) ?? "lainnya"] ?? colors.lainnya;
  const ink = textOn(color);
  const petName = pet?.name ?? "Hewan";
  const latest = records.at(-1) ?? null;
  const canWrite = MEDICAL_WRITERS.includes(staff.role);
  const otherPets = owner?.pets.filter((p) => p.id !== visit.pet_id) ?? [];
  const severe = getSevereAllergens(allergies);
  const ascending = [...weights].sort((a, b) => a.measured_at.localeCompare(b.measured_at));
  const latestWeight = vitals?.weight_kg ?? (ascending.length ? Number(ascending.at(-1)!.weight_kg) : null);
  const sub = [
    pet ? (PET_SPECIES_LABEL[pet.species as PetSpecies] ?? pet.species) : null,
    pet?.sex ? (PET_SEX_LABEL[pet.sex as PetSex] ?? pet.sex).toLowerCase() : null,
    ageLabel(pet?.birth_date ?? null),
  ]
    .filter(Boolean)
    .join(" ");
  const serviceLine = [visit.service?.name, visit.doctor?.full_name && `dengan ${visit.doctor.full_name}`]
    .filter(Boolean)
    .join(" ");
  const pill = "inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium";

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 pb-24 md:pb-6" style={{ "--c": color } as CSSProperties}>
      <Link href="/admin" className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm">
        <ArrowLeft className="size-4" />
        Beranda
      </Link>

      {/* Kartu pasien berwarna layanan */}
      <section className="relative overflow-hidden rounded-[22px] p-5 md:p-6" style={{ background: color, color: ink }}>
        <span className="pointer-events-none absolute -top-10 -right-10 size-56 rounded-full bg-white/10" />
        <div className="relative flex items-center gap-4">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- URL bertanda tangan, berumur pendek
            <img src={photo} alt="" className="size-16 shrink-0 rounded-2xl border-[3px] border-white/60 object-cover md:size-[72px]" />
          ) : (
            <span className="grid size-16 shrink-0 place-items-center rounded-2xl border-[3px] border-white/60 bg-white/15 md:size-[72px]">
              <PawPrint className="size-7" />
            </span>
          )}
          <div className="min-w-0">
            <h1 className="font-heading flex flex-wrap items-center gap-2 text-[26px] leading-tight font-bold md:text-3xl">
              {petName}
              {visit.priority && (
                <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-red-700">
                  <AlertTriangle className="size-3" />
                  Darurat
                </span>
              )}
            </h1>
            <p className="text-[13px] opacity-85">{[sub, serviceLine].filter(Boolean).join(" · ")}</p>
            {visit.medical_record_number && <p className="text-xs tabular-nums opacity-70">{visit.medical_record_number.replace(/^RM-/, "")}</p>}
          </div>
        </div>
        {pet?.client && (
          <div className="relative mt-4 flex flex-wrap gap-2">
            <Link href={`/admin/pasien/klien/${pet.client_id}`} className={cn(pill, "bg-white/20")}>
              <User className="size-4" />
              {pet.client.full_name}
            </Link>
            <a
              href={`https://wa.me/${waNumber(pet.client.phone)}`}
              target="_blank"
              rel="noreferrer"
              className={cn(pill, "bg-white text-[var(--c)]")}
            >
              <MessageCircle className="size-4" />
              Chat WA
            </a>
            {otherPets.map((p) => (
              <Link key={p.id} href={`/admin/pasien/hewan/${p.id}`} className={cn(pill, "bg-white/20")}>
                <PawPrint className="size-4" />
                {p.name}
              </Link>
            ))}
          </div>
        )}
      </section>

      <VisitFlow
        visitId={visitId}
        status={status}
        color={color}
        invoiceId={invoice?.id ?? null}
        followUp={{
          pets: owner?.pets.map((p) => ({ id: p.id, name: p.name })) ?? [{ id: visit.pet_id, name: petName }],
          services: services.map((s) => ({ id: s.id, name: s.name })),
          doctors: doctors.map((d) => ({ id: d.id, full_name: d.full_name })),
          defaults: { petId: visit.pet_id, serviceId: visit.service_id, doctorId: visit.doctor_id },
        }}
      />

      {(visit.chief_complaint || visit.notes) && (
        <section className="bg-card space-y-1 rounded-2xl border px-4 py-3 text-[15px]">
          {visit.chief_complaint && (
            <p>
              <span className="text-muted-foreground text-xs font-semibold">Alasan kunjungan </span>
              {visit.chief_complaint}
            </p>
          )}
          {visit.notes && (
            <p>
              <span className="text-muted-foreground text-xs font-semibold">Catatan </span>
              {visit.notes}
            </p>
          )}
        </section>
      )}

      {severe.length > 0 && <SevereAllergyBanner allergens={severe} />}

      <nav className="bg-muted flex gap-1 rounded-2xl p-1" aria-label="Bagian kunjungan">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={t.key === "periksa" ? `/admin/pemeriksaan/${visitId}` : `/admin/pemeriksaan/${visitId}?tab=${t.key}`}
            aria-current={tab === t.key ? "page" : undefined}
            className={cn(
              "font-heading flex-1 rounded-xl py-2 text-center text-sm font-medium",
              tab === t.key ? "bg-card shadow-sm" : "text-muted-foreground",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {tab === "periksa" && (
        <PeriksaTab
          visitId={visitId}
          status={status}
          staffRole={staff.role}
          canWrite={canWrite}
          color={color}
          latest={latest}
          records={records}
          vitals={{ weight: latestWeight, temperature: vitals?.temperature_c ?? null }}
          weights={ascending.map((w) => ({ kg: Number(w.weight_kg), year: new Date(w.measured_at).getFullYear() }))}
          receptionNote={visit.reception_note}
          petId={visit.pet_id}
          petName={petName}
          allergens={allergies.map((a) => a.allergen)}
        />
      )}

      {tab === "keranjang" && (
        <VisitCart
          visitId={visitId}
          items={cart}
          catalog={catalog}
          invoiceExists={invoice !== null}
          canEdit={TREATMENT_WRITERS.includes(staff.role) && ["triaged", "in_exam", "treatment"].includes(status)}
        />
      )}

      {tab === "riwayat" && <RiwayatTab petId={visit.pet_id} visitId={visitId} weights={weights} />}
    </div>
  );
}

async function PeriksaTab({
  visitId,
  status,
  staffRole,
  canWrite,
  color,
  latest,
  records,
  vitals,
  weights,
  receptionNote,
  petId,
  petName,
  allergens,
}: {
  visitId: string;
  status: VisitStatus;
  staffRole: StaffRole;
  canWrite: boolean;
  color: string;
  latest: Awaited<ReturnType<typeof listMedicalRecordsByVisit>>[number] | null;
  records: Awaited<ReturnType<typeof listMedicalRecordsByVisit>>;
  vitals: { weight: number | null; temperature: number | null };
  weights: { kg: number; year: number }[];
  receptionNote: string | null;
  petId: string;
  petName: string;
  allergens: string[];
}) {
  const [attachments, prescriptions, drugs, petForRx, diagnoses, treatments] = await Promise.all([
    listAttachmentsByRecordIds(records.map((r) => r.id)),
    listPrescriptionsByVisit(visitId).then((list) =>
      Promise.all(list.map(async (rx) => ({ ...rx, items: await listPrescriptionItems(rx.id) }))),
    ),
    listActiveDrugs(),
    getPetForPrescription(petId),
    Promise.all(records.map(async (r) => [r.id, await listDiagnosesByRecord(r.id)] as const)).then(Object.fromEntries),
    Promise.all(records.map(async (r) => [r.id, await listTreatmentsByRecord(r.id)] as const)).then(Object.fromEntries),
  ]);
  const canUpload = canUploadAttachment(staffRole) && canAttachDuringVisit(status);
  const clinicalActive = ["checked_in", "triaged", "in_exam", "treatment", "awaiting_payment"].includes(status);

  return (
    <>
      <VitalTiles
        visitId={visitId}
        weight={vitals.weight}
        temperature={vitals.temperature}
        weights={weights}
        canEdit={TREATMENT_WRITERS.includes(staffRole) && clinicalActive}
      />

      <VisitNotes
        visitId={visitId}
        recordId={latest?.id ?? null}
        initial={{
          subjective: latest?.subjective ?? "",
          objective: latest?.objective ?? "",
          assessment: latest?.assessment ?? "",
          plan: latest?.plan ?? "",
        }}
        canWrite={canWrite}
        canRecord={RECORDABLE.includes(status)}
        color={color}
      >
        <div className="border-t px-4 py-3.5">
          <span className="text-muted-foreground text-xs font-semibold">Foto & dokumen</span>
          <div className="mt-2">
            {latest ? (
              <AttachmentPanel
                recordId={latest.id}
                attachments={attachments.filter((a) => a.medical_record_id === latest.id)}
                canUpload={canUpload}
                canArchive={staffRole === "admin"}
              />
            ) : (
              <p className="text-muted-foreground/70 text-[15px]">Isi catatan dulu, lalu foto bisa ditambahkan.</p>
            )}
          </div>
        </div>
        <ReceptionNote visitId={visitId} initial={receptionNote} />
      </VisitNotes>

      {(prescriptions.length > 0 || canWrite) && (
        <details className="bg-card group rounded-2xl border">
          <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3.5 font-medium">
            Resep & dosis{prescriptions.length > 0 && ` (${prescriptions.length})`}
            <ChevronDown className="text-muted-foreground size-4 transition-transform group-open:rotate-180" />
          </summary>
          <div className="space-y-4 border-t p-4">
            {prescriptions.length > 0
              ? prescriptions.map((rx) => (
                  <PrescriptionCard
                    key={rx.id}
                    prescription={rx}
                    items={rx.items}
                    drugs={drugs}
                    petWeightKg={petForRx?.weight_kg ?? null}
                    allergens={allergens}
                    canWrite={canWrite}
                    canDispense={DISPENSE_ROLES.includes(staffRole)}
                  />
                ))
              : <PrescriptionForm visitId={visitId} petName={petName} />}
          </div>
        </details>
      )}

      {records.length > 0 && (
        <details className="bg-card group rounded-2xl border">
          <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3.5 font-medium">
            Detail rekam medis
            <ChevronDown className="text-muted-foreground size-4 transition-transform group-open:rotate-180" />
          </summary>
          <div className="space-y-3 border-t p-4">
            {[...records].reverse().map((record, idx) => (
              <MedicalRecordCard
                key={record.id}
                record={record}
                recordIndex={records.length - 1 - idx}
                diagnoses={diagnoses[record.id] ?? []}
                treatments={treatments[record.id] ?? []}
                allergens={allergens}
                canWrite={canWrite}
                canWriteClinical={TREATMENT_WRITERS.includes(staffRole)}
                attachments={attachments.filter((a) => a.medical_record_id === record.id)}
                canUploadAttachments={false}
                canArchiveAttachments={staffRole === "admin"}
              />
            ))}
          </div>
        </details>
      )}
    </>
  );
}

async function RiwayatTab({
  petId,
  visitId,
  weights,
}: {
  petId: string;
  visitId: string;
  weights: Awaited<ReturnType<typeof listPetWeights>>;
}) {
  const history = (await listMedicalHistoryByPet(petId)).filter((h) => h.visit_id !== visitId);
  return (
    <>
      <PetWeightCard entries={weights} compact />
      <section className="bg-card overflow-hidden rounded-2xl border">
        <h2 className="font-heading px-4 pt-4 pb-2 font-semibold">Kunjungan sebelumnya</h2>
        {history.length === 0 ? (
          <p className="text-muted-foreground px-4 pb-4 text-sm">Belum ada kunjungan lain.</p>
        ) : (
          history.map((h) => {
            const record = h.records.at(-1);
            const summary = record?.assessment || record?.plan || h.chief_complaint || "Tanpa catatan";
            return (
              <Link
                key={h.visit_id}
                href={`/admin/pemeriksaan/${h.visit_id}`}
                className="hover:bg-muted/50 block border-t px-4 py-3"
              >
                <span className="text-muted-foreground block text-xs">
                  {DATE.format(new Date(h.scheduled_at ?? h.created_at))}
                  {h.doctor_name && ` · ${h.doctor_name}`}
                </span>
                <span className="line-clamp-2 text-[15px]">{summary}</span>
              </Link>
            );
          })
        )}
      </section>
    </>
  );
}
