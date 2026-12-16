
import { z } from "zod";

export class MedicalRecordError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MedicalRecordError";
  }
}

export const soapSchema = z
  .object({
    subjective: z.string().trim().max(2000, "Subjektif maksimal 2000 karakter").transform(v => v === "" ? null : v),
    objective: z.string().trim().max(2000, "Objektif maksimal 2000 karakter").transform(v => v === "" ? null : v),
    assessment: z.string().trim().max(2000, "Asesmen maksimal 2000 karakter").transform(v => v === "" ? null : v),
    plan: z.string().trim().max(2000, "Rencana maksimal 2000 karakter").transform(v => v === "" ? null : v),
    follow_up_on: z.string().trim().transform(v => v === "" ? null : v).refine(
      v => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v),
      "Tanggal follow-up tidak valid"
    ),
  })
  .refine(
    (data) =>
      data.subjective !== null ||
      data.objective !== null ||
      data.assessment !== null ||
      data.plan !== null,
    { message: "Isi minimal satu bagian SOAP.", path: ["subjective"] }
  );

export type SoapInput = z.output<typeof soapSchema>;

export const diagnosisSchema = z.object({
  code: z.string().trim().max(20, "Kode diagnosis maksimal 20 karakter").transform(v => v === "" ? null : v).optional().nullable(),
  name: z.string().trim().min(1, "Nama diagnosis wajib diisi").max(200, "Nama diagnosis maksimal 200 karakter"),
  is_primary: z.boolean().optional().default(false),
  notes: z.string().trim().max(1000, "Catatan diagnosis maksimal 1000 karakter").transform(v => v === "" ? null : v).optional().nullable(),
});

export type DiagnosisInput = z.output<typeof diagnosisSchema>;

export const treatmentSchema = z.object({
  name: z.string().trim().min(1, "Nama tindakan wajib diisi").max(200, "Nama tindakan maksimal 200 karakter"),
  notes: z.string().trim().max(1000, "Catatan tindakan maksimal 1000 karakter").transform(v => v === "" ? null : v),
  performed_at: z.string().trim().refine(
    v => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(v),
    "Waktu tindakan tidak valid (ISO 8601 UTC)"
  ),
});

export type TreatmentInput = z.output<typeof treatmentSchema>;

export const idSchema = z.uuid("ID tidak valid");

export function assertVet(role: string): void {
  if (!["vet", "admin"].includes(role)) {
    throw new MedicalRecordError("Hanya dokter atau admin yang boleh melakukan aksi ini.");
  }
}

export function assertClinical(role: string): void {
  if (!["vet", "admin", "paramedic"].includes(role)) {
    throw new MedicalRecordError("Hanya dokter, admin, atau paramedis yang boleh melakukan aksi ini.");
  }
}

export function assertVisitForMedicalRecord(status: string): void {
  const allowed = ["triaged", "in_exam", "treatment", "awaiting_payment", "paid", "completed"];
  if (!allowed.includes(status)) {
    throw new MedicalRecordError(`Kunjungan status "${status}" tidak bisa ditulis rekam medis.`);
  }
}

export function hasSevereAllergy(allergies: readonly { severity: string; active: boolean }[]): boolean {
  return allergies.some(a => a.active && a.severity === "berat");
}

export function getSevereAllergens(allergies: readonly { allergen: string; severity: string; active: boolean }[]): string[] {
  return allergies
    .filter(a => a.active && a.severity === "berat")
    .map(a => a.allergen);
}

export function findAllergyConflicts(
  allergies: readonly { allergen: string; active: boolean }[],
  text: string
): string[] {
  const haystack = text.toLowerCase();
  const matched = new Set<string>();

  for (const allergy of allergies) {
    if (!allergy.active) continue;
    const name = allergy.allergen.trim();
    if (name.length < 3) continue;
    if (haystack.includes(name.toLowerCase())) matched.add(name);
  }

  return [...matched];
}

export function assertCanSupersede(
  supersedesId: string | null,
  existingRecord: { id: string; superseded_at: string | null } | null
): void {
  if (!supersedesId) return;
  if (!existingRecord) {
    throw new MedicalRecordError("Rekam medis yang digantikan tidak ditemukan.");
  }
  if (existingRecord.superseded_at !== null) {
    throw new MedicalRecordError("Rekam medis tersebut sudah digantikan dan tidak bisa dipakai sebagai dasar revisi.");
  }
}