/**
 * Domain resep — tanpa I/O.
 *
 * ATURAN:
 * - calculated_dose_mg hanyalah SARAN. Tidak pernah menjadi keputusan.
 * - Yang disimpan dan dipakai: approved_dose_mg + approved_by (dokter atau admin aktif, ADR 0009).
 * - Resep append-only: tidak ada UPDATE/DELETE pada items; koreksi = item baru dengan status cancelled.
 * - Status resep: draft → final (semua item approved) → dispensed.
 * - Dispense (menyerahkan obat) hanya oleh dokter/paramedis, dan stok selalu
 *   dipotong lewat ledger `stock_movements` (FIFO di DB, bukan UPDATE stok).
 */

import { z } from "zod";
import { findAllergyConflicts } from "./medical-record";

export class PrescriptionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PrescriptionError";
  }
}

/** Input item resep untuk DRAFT — approved_dose_mg opsional (diisi saat approve). */
export const prescriptionItemDraftSchema = z.object({
  drug_id: z.uuid("Obat tidak valid"),
  /** Dosis saran sistem (mg/kg × berat). Hanya untuk tampilan, tidak disimpan sebagai keputusan. */
  calculated_dose_mg: z.number().positive().optional().nullable(),
  /** Dosis yang disetujui dokter (mg). Diisi nanti saat approve, bukan saat create draft. */
  approved_dose_mg: z.number().positive("Dosis disetujui harus lebih dari 0").optional().nullable(),
  /** Volume yang disetujui (ml), jika obat cair. */
  approved_dose_ml: z.number().positive().optional().nullable(),
  /** Frekuensi pemberian, mis. "2×1", "1×1", "3×1". */
  frequency: z.string().trim().min(1, "Frekuensi wajib diisi").max(50, "Frekuensi maksimal 50 karakter"),
  /** Durasi dalam hari. */
  duration_days: z.number().int().positive("Durasi harus bilangan bulat positif"),
  /** Jumlah unit yang diresepkan (tablet, botol, vial, dll). */
  quantity: z.number().int().positive("Jumlah harus bilangan bulat positif"),
  /** Petunjuk tambahan. */
  instructions: z.string().trim().max(500, "Petunjuk maksimal 500 karakter").transform((v) => (v === "" ? null : v)).optional().nullable(),
});

/** Input item resep untuk VALIDASI final — approved_dose_mg wajib. */
export const prescriptionItemFinalSchema = prescriptionItemDraftSchema.extend({
  approved_dose_mg: z.number().positive("Dosis disetujui harus lebih dari 0"),
});

export type PrescriptionItemDraftInput = z.output<typeof prescriptionItemDraftSchema>;
export type PrescriptionItemFinalInput = z.output<typeof prescriptionItemFinalSchema>;

/** Validasi: dokter & admin boleh menulis resep & item. */
export function assertVet(role: string): void {
  if (!["vet", "admin"].includes(role)) {
    throw new PrescriptionError("Hanya dokter atau admin yang boleh melakukan aksi ini.");
  }
}

/** Validasi: kunjungan harus status yang memungkinkan resep. */
export function assertVisitForPrescription(status: string): void {
  const allowed = ["in_exam", "treatment", "awaiting_payment", "paid", "completed"];
  if (!allowed.includes(status)) {
    throw new PrescriptionError(`Kunjungan status "${status}" tidak bisa membuat resep.`);
  }
}

/** Validasi: item resep tidak boleh kosong saat finalkan. */
export function assertPrescriptionNotEmpty(items: readonly PrescriptionItemDraftInput[]): void {
  if (items.length === 0) {
    throw new PrescriptionError("Resep kosong tidak bisa difinalkan.");
  }
}

/** Transisi status resep yang sah. Server wajib memanggil ini sebelum UPDATE status. */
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

/** Peran yang boleh menyerahkan obat (dispense). */
const DISPENSE_ROLES: readonly string[] = ["vet", "paramedic"];

/** Validasi: hanya dokter & paramedis yang boleh dispense. */
export function assertCanDispense(role: string): void {
  if (!DISPENSE_ROLES.includes(role)) {
    throw new PrescriptionError("Hanya dokter atau paramedis yang boleh menyerahkan obat.");
  }
}

/** Validasi: hanya resep final yang bisa diserahkan. */
export function assertPrescriptionDispensable(status: string): void {
  if (status !== "final") {
    throw new PrescriptionError(
      `Resep status "${status}" tidak bisa diserahkan; hanya resep final yang siap dispense.`,
    );
  }
}

/**
 * Cari alergen aktif yang cocok dengan nama/generic obat.
 * Dipakai UI (peringatan saat memilih obat) dan server (wajib konfirmasi).
 */
export function findDrugAllergyConflicts(
  allergies: readonly { allergen: string; active: boolean }[],
  drug: { name: string; generic?: string | null },
): string[] {
  return findAllergyConflicts(allergies, `${drug.name} ${drug.generic ?? ""}`);
}

/** Validasi: semua item harus punya approved_dose_mg. */
export function assertAllItemsApproved(items: readonly PrescriptionItemDraftInput[]): void {
  for (const item of items) {
    if (item.approved_dose_mg === undefined || item.approved_dose_mg === null) {
      throw new PrescriptionError("Semua item resep wajib punya dosis yang disetujui sebelum final.");
    }
  }
}

/** Hitung total unit dari item resep. */
export function calculateTotalQuantity(items: readonly PrescriptionItemDraftInput[]): number {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

/** Format item untuk ditampilkan di UI. */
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