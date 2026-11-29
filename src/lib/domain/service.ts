import { z } from "zod";
import { addDays } from "@/lib/domain/scheduling";

/** Nilai CHECK `services.category` (0003_clinical.sql) beserta label UI. */
export const SERVICE_CATEGORIES = {
  konsultasi: "Konsultasi",
  vaksin: "Vaksin",
  grooming: "Grooming",
  bedah: "Bedah",
  laboratorium: "Laboratorium",
  rawat_inap: "Rawat inap",
  penitipan: "Penitipan",
  lainnya: "Lainnya",
} as const;

export type ServiceCategory = keyof typeof SERVICE_CATEGORIES;

export const serviceSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]+(-[A-Za-z0-9]+)*$/, "Huruf, angka, dan tanda minus (tanpa spasi)."),
  name: z.string().trim().min(1, "Wajib diisi.").max(120, "Maksimal 120 karakter."),
  category: z.enum(Object.keys(SERVICE_CATEGORIES) as [ServiceCategory, ...ServiceCategory[]], {
    error: "Pilih kategori.",
  }),
  duration_minutes: z.coerce
    .number()
    .int("1–1440 menit.")
    .min(1, "1–1440 menit.")
    .max(1440, "1–1440 menit."),
  description: z.string().trim().max(500, "Maksimal 500 karakter."),
});

export type ServiceInput = z.infer<typeof serviceSchema>;

/** "150.000" → 150000. Hanya digit; desimal/negatif ditolak. */
export function parseRupiahInput(value: string): number | null {
  const trimmed = value.trim();
  if (!/^[\d.\s]+$/.test(trimmed)) return null;
  const digits = trimmed.replace(/\D/g, "");
  if (digits === "") return null;
  const n = Number(digits);
  return Number.isSafeInteger(n) ? n : null;
}

export type PriceRow = { id: string; price: number; valid_from: string; valid_to: string | null };

export type PricePlan =
  | { kind: "update"; id: string }
  | { kind: "insert"; close?: { id: string; valid_to: string } };

/**
 * Spec §3.1: tarif baru = baris baru; baris dengan valid_from yang sama
 * dikoreksi; baris terbuka sebelumnya ditutup sehari sebelum tarif baru.
 * CHECK `valid_to > valid_from` → kalau tarif lama baru mulai kemarin,
 * tutup di hari tarif baru (tumpang satu hari; lookup memilih valid_from terbaru).
 */
export function planPriceChange(prices: PriceRow[], from: string, today: string): PricePlan {
  if (from < today) throw new Error("Tanggal berlaku tidak boleh di masa lalu.");
  const same = prices.find((p) => p.valid_from === from);
  if (same) return { kind: "update", id: same.id };
  const open = prices.find((p) => p.valid_to === null && p.valid_from < from);
  if (!open) return { kind: "insert" };
  const dayBefore = addDays(from, -1);
  return {
    kind: "insert",
    close: { id: open.id, valid_to: dayBefore > open.valid_from ? dayBefore : from },
  };
}
