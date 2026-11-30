import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Search, Stethoscope, FileText, ShieldAlert, Pill } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/pagination";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TransitionForm } from "@/components/visit-transition-form";
import { requireStaff } from "@/lib/auth/session";
import { getPetById } from "@/lib/db/patients";
import {
  getActiveAllergies,
  getVisitForMedicalRecord,
  listDiagnosesByRecord,
  listMedicalRecordArchive,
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
import { PET_SPECIES_LABEL, type PetSpecies } from "@/lib/domain/patient";
import { PAGE_SIZE, parsePage } from "@/lib/domain/pagination";
import { availableTransitions } from "@/lib/domain/queue";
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

const ARCHIVE_DATE = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeZone: "Asia/Jakarta",
});

const ARCHIVE_TIME = new Intl.DateTimeFormat("id-ID", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

function archiveHref(query: string, page: number): string {
  const search = new URLSearchParams();
  if (query) search.set("q", query);
  if (page > 1) search.set("page", String(page));
  const params = search.toString();
  return params ? `/admin/medis?${params}` : "/admin/medis";
}

/**
 * Arsip semua rekam medis — seluruh waktu, terbaru dulu, dengan pencarian
 * nama hewan/klien. Setiap baris membuka ruang periksa kunjungannya.
 */
async function ArchivePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const { q = "", page: pageParam } = await searchParams;
  const requested = Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1);
  let { rows, total } = await listMedicalRecordArchive(q, requested);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = parsePage(String(requested), totalPages);
  if (page !== requested) {
    ({ rows, total } = await listMedicalRecordArchive(q, page));
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Rekam medis</h1>
        <p className="text-muted-foreground mt-1">
          Arsip seluruh rekam medis. Buka satu baris untuk melihat kunjungan dan
          catatan medisnya.
        </p>
      </div>

      <form action="/admin/medis" className="flex max-w-md items-center gap-2">
        <Input
          name="q"
          defaultValue={q}
          placeholder="Cari nama hewan atau klien"
          aria-label="Cari arsip rekam medis"
        />
        <Button type="submit" variant="outline">
          <Search className="size-4" />
          Cari
        </Button>
      </form>

      {rows.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <FileText className="text-muted-foreground/50 mx-auto size-10" />
            <p className="mt-3 font-medium">
              {q ? "Tidak ada rekam medis yang cocok" : "Belum ada rekam medis"}
            </p>
            <p className="text-muted-foreground mt-1 text-sm">
              {q
                ? `Tidak ada nama hewan atau klien yang cocok dengan “${q}”.`
                : "Rekam medis muncul di sini setelah dokter menyimpan catatan SOAP."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="px-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-6">Waktu</TableHead>
                  <TableHead>Hewan &amp; Klien</TableHead>
                  <TableHead className="hidden md:table-cell">Dokter</TableHead>
                  <TableHead className="hidden lg:table-cell">Asesmen</TableHead>
                  <TableHead className="pr-6 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="tabular pl-6">
                      <p>{ARCHIVE_DATE.format(new Date(row.created_at))}</p>
                      <p className="text-muted-foreground text-xs">
                        {ARCHIVE_TIME.format(new Date(row.created_at))} WIB
                      </p>
                    </TableCell>
                    <TableCell>
                      <Link
                        href={`/admin/medis?visit_id=${row.visit_id}`}
                        className="font-medium hover:underline"
                      >
                        {row.pet_name}
                      </Link>
                      <p className="text-muted-foreground text-xs">
                        {PET_SPECIES_LABEL[row.species as PetSpecies] ?? row.species} ·{" "}
                        {row.client_name}
                      </p>
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden md:table-cell">
                      {row.author_name ?? "—"}
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden lg:table-cell">
                      <p className="line-clamp-2 max-w-72">{row.assessment ?? "—"}</p>
                    </TableCell>
                    <TableCell className="pr-6 text-right">
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/admin/medis?visit_id=${row.visit_id}`}>Buka</Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="px-6">
              <Pagination
                page={page}
                totalPages={totalPages}
                totalItems={total}
                pageSize={PAGE_SIZE}
                hrefForPage={(target) => archiveHref(q, target)}
              />
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default async function MedisPage({
  searchParams,
}: {
  searchParams: Promise<{ visit_id?: string; q?: string; page?: string }>;
}) {
  await connection();
  const staff = await requireStaff();
  const { visit_id } = await searchParams;

  if (!READ_ROLES.includes(staff.role)) {
    return <NoAccessNotice />;
  }

  if (!visit_id) {
    return <ArchivePage searchParams={searchParams} />;
  }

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
            <Link href="/admin/medis">
              <Search className="size-4 mr-1.5" />
              Kembali ke arsip rekam medis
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
