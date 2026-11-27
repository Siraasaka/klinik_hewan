import { z } from "zod";

/**
 * Rawat inap & penitipan.
 *
 * Tanggal form adalah tanggal kalender WIB (`YYYY-MM-DD`). Konversi ke instant
 * dilakukan di sini supaya Server Action tidak pernah memanggil `new Date()`
 * pada input mentah (tanggal kosong dulu melempar RangeError sebelum validasi).
 */

export class BoardingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BoardingError";
  }
}

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** `YYYY-MM-DD` (WIB) → instant ISO `...+07:00`. Melempar bila tanggal tidak nyata. */
export function wibDateToIso(date: string): string {
  if (!DATE_ONLY.test(date)) throw new BoardingError("Tanggal tidak valid.");
  const ms = Date.parse(`${date}T00:00:00+07:00`);
  if (Number.isNaN(ms)) throw new BoardingError("Tanggal tidak valid.");
  // Tolak tanggal yang "digulung" JavaScript, mis. 2026-02-31 → 3 Maret.
  if (new Date(ms + WIB_OFFSET_MS).toISOString().slice(0, 10) !== date) {
    throw new BoardingError("Tanggal tidak valid.");
  }
  return `${date}T00:00:00+07:00`;
}

export function isValidWibDate(date: string): boolean {
  try {
    wibDateToIso(date);
    return true;
  } catch {
    return false;
  }
}

const wibDateField = z
  .string()
  .refine(isValidWibDate, "Tanggal tidak valid.")
  .transform(wibDateToIso);

export const boardingKinds = ["inap", "penitipan"] as const;
export const boardingLogKinds = ["note", "feeding", "medication", "vitals"] as const;
export const kennelKinds = ["inap", "penitipan", "isolasi"] as const;

export const kennelSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, "Kode kandang wajib diisi.")
    .max(20, "Kode kandang maksimal 20 karakter."),
  kind: z.enum(kennelKinds),
  size_label: z
    .string()
    .trim()
    .max(40, "Ukuran maksimal 40 karakter.")
    .transform((value) => value || null),
  daily_rate: z.coerce
    .number()
    .int("Tarif harus rupiah bulat.")
    .nonnegative("Tarif tidak boleh negatif.")
    .refine(Number.isSafeInteger, "Tarif terlalu besar."),
  capacity: z.coerce
    .number()
    .int("Kapasitas harus bilangan bulat.")
    .min(1, "Kapasitas minimal 1.")
    .max(50, "Kapasitas maksimal 50."),
  active: z.boolean(),
});

export const kennelUpdateSchema = kennelSchema.extend({
  id: z.uuid("Kandang tidak valid."),
});

export const boardingStaySchema = z.object({
  pet_id: z.uuid("Pilih hewan."),
  visit_id: z.uuid("Kunjungan tidak valid.").optional().or(z.literal("")),
  kennel_id: z.uuid("Pilih kandang."),
  kind: z.enum(boardingKinds),
  admitted_on: wibDateField,
  daily_rate: z.coerce
    .number()
    .int("Tarif harus rupiah bulat.")
    .nonnegative("Tarif tidak boleh negatif.")
    .refine(Number.isSafeInteger, "Tarif terlalu besar."),
  notes: z.string().trim().max(1000, "Catatan maksimal 1000 karakter.").optional(),
});

export const boardingNoteSchema = z.object({
  stay_id: z.uuid("Pilih hunian."),
  kind: z.enum(boardingLogKinds).default("note"),
  body: z
    .string()
    .trim()
    .min(1, "Catatan wajib diisi.")
    .max(2000, "Catatan maksimal 2000 karakter."),
});

export const dischargeStaySchema = z.object({
  stay_id: z.uuid("Pilih hunian."),
  discharged_on: wibDateField,
});

export type BoardingStayInput = z.output<typeof boardingStaySchema>;
export type BoardingNoteInput = z.output<typeof boardingNoteSchema>;
export type DischargeStayInput = z.output<typeof dischargeStaySchema>;
export type KennelInput = z.output<typeof kennelSchema>;
export type KennelUpdateInput = z.output<typeof kennelUpdateSchema>;
