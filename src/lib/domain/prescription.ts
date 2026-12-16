
import { z } from "zod";
import { findAllergyConflicts } from "./medical-record";

export class PrescriptionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PrescriptionError";
  }
}

export const prescriptionItemDraftSchema = z.object({
  drug_id: z.uuid("Obat tidak valid"),
  calculated_dose_mg: z.number().positive().optional().nullable(),
  approved_dose_mg: z.number().positive("Dosis disetujui harus lebih dari 0").optional().nullable(),
  approved_dose_ml: z.number().positive().optional().nullable(),
  frequency: z.string().trim().min(1, "Frekuensi wajib diisi").max(50, "Frekuensi maksimal 50 karakter"),
  duration_days: z.number().int().positive("Durasi harus bilangan bulat positif"),
  quantity: z.number().int().positive("Jumlah harus bilangan bulat positif"),
  instructions: z.string().trim().max(500, "Petunjuk maksimal 500 karakter").transform((v) => (v === "" ? null : v)).optional().nullable(),
});

export const prescriptionItemFinalSchema = prescriptionItemDraftSchema.extend({
  approved_dose_mg: z.number().positive("Dosis disetujui harus lebih dari 0"),
});

export type PrescriptionItemDraftInput = z.output<typeof prescriptionItemDraftSchema>;
export type PrescriptionItemFinalInput = z.output<typeof prescriptionItemFinalSchema>;

export function assertVet(role: string): void {
  if (!["vet", "admin"].includes(role)) {
    throw new PrescriptionError("Hanya dokter atau admin yang boleh melakukan aksi ini.");
  }
}

export function assertVisitForPrescription(status: string): void {
  const allowed = ["in_exam", "treatment", "awaiting_payment", "paid", "completed"];
  if (!allowed.includes(status)) {
    throw new PrescriptionError(`Kunjungan status "${status}" tidak bisa membuat resep.`);
  }
}

export function assertPrescriptionNotEmpty(items: readonly PrescriptionItemDraftInput[]): void {
  if (items.length === 0) {
    throw new PrescriptionError("Resep kosong tidak bisa difinalkan.");
  }
}

const PRESCRIPTION_TRANSITIONS: Record<string, readonly string[]> = {
  draft: ["final", "cancelled"],
  final: ["dispensed", "cancelled"],
  dispensed: [],
  cancelled: [],
};

export function assertPrescriptionTransition(from: string, to: string): void {
  const allowed = PRESCRIPTION_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw new PrescriptionError(`Transisi status resep "${from}" → "${to}" tidak sah.`);
  }
}

const DISPENSE_ROLES: readonly string[] = ["vet", "paramedic"];

export function assertCanDispense(role: string): void {
  if (!DISPENSE_ROLES.includes(role)) {
    throw new PrescriptionError("Hanya dokter atau paramedis yang boleh menyerahkan obat.");
  }
}

export function assertPrescriptionDispensable(status: string): void {
  if (status !== "final") {
    throw new PrescriptionError(
      `Resep status "${status}" tidak bisa diserahkan; hanya resep final yang siap dispense.`,
    );
  }
}

export function findDrugAllergyConflicts(
  allergies: readonly { allergen: string; active: boolean }[],
  drug: { name: string; generic?: string | null },
): string[] {
  return findAllergyConflicts(allergies, `${drug.name} ${drug.generic ?? ""}`);
}

export function assertAllItemsApproved(items: readonly PrescriptionItemDraftInput[]): void {
  for (const item of items) {
    if (item.approved_dose_mg === undefined || item.approved_dose_mg === null) {
      throw new PrescriptionError("Semua item resep wajib punya dosis yang disetujui sebelum final.");
    }
  }
}

export function calculateTotalQuantity(items: readonly PrescriptionItemDraftInput[]): number {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

export function formatPrescriptionItem(item: PrescriptionItemDraftInput & { drug_name?: string }): string {
  const name = item.drug_name ?? `Obat #${item.drug_id.slice(0, 8)}`;
  const dose =
    item.approved_dose_mg === null || item.approved_dose_mg === undefined
      ? item.calculated_dose_mg != null
        ? `saran ${item.calculated_dose_mg} mg (belum disetujui)`
        : "dosis belum disetujui"
      : item.approved_dose_ml
        ? `${item.approved_dose_mg} mg (${item.approved_dose_ml} ml)`
        : `${item.approved_dose_mg} mg`;
  const base = `${name} — ${dose} · ${item.frequency} · ${item.duration_days} hari · ${item.quantity}`;
  return item.instructions ? `${base} · ${item.instructions}` : base;
}