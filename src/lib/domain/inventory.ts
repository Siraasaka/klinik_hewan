import { z } from "zod";

/**
 * Domain inventori — tanpa I/O.
 *
 * Stok tidak pernah disimpan sebagai angka yang bisa diedit langsung. Semua
 * perubahan masuk ke ledger `stock_movements`; UI hanya menampilkan hasil
 * hitung dari view. Modul ini hanya memutuskan label, arah, dan validasi input.
 */

export class InventoryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InventoryError";
  }
}

/** Ambang "hampir kedaluwarsa" — sejalan dengan `v_expiring_batches`. */
export const EXPIRY_SOON_DAYS = 60;

const DAY_MS = 86_400_000;

export type StockLevel = "out" | "low" | "ok";
export type ExpiryLevel = "expired" | "soon" | "ok";

export const STOCK_LEVEL_LABEL: Record<StockLevel, string> = {
  out: "Habis",
  low: "Rendah",
  ok: "Aman",
};

export const EXPIRY_LEVEL_LABEL: Record<ExpiryLevel, string> = {
  expired: "Kedaluwarsa",
  soon: "Hampir kedaluwarsa",
  ok: "Aman",
};

/** Level stok dari hasil hitung ledger, bukan angka yang disimpan. */
export function stockLevel(stock: number, minStock: number): StockLevel {
  if (!Number.isInteger(stock) || !Number.isInteger(minStock)) {
    throw new InventoryError("Stok dan batas minimum harus bilangan bulat.");
  }
  if (minStock < 0) {
    throw new InventoryError("Batas minimum stok tidak boleh negatif.");
  }
  if (stock <= 0) return "out";
  if (stock <= minStock) return "low";
  return "ok";
}

function parseDateOnly(value: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new InventoryError("Tanggal harus berformat YYYY-MM-DD.");
  }
  const parsed = Date.parse(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed)) {
    throw new InventoryError("Tanggal tidak valid.");
  }
  return parsed;
}

/** Selisih hari (bisa negatif) antara kedaluwarsa dan hari ini. */
export function daysUntilExpiry(expiryDate: string, today: string): number {
  return Math.round((parseDateOnly(expiryDate) - parseDateOnly(today)) / DAY_MS);
}

/** Level kedaluwarsa: lewat, hampir (≤ 60 hari), atau aman. */
export function expiryLevel(
  expiryDate: string,
  today: string,
  soonDays: number = EXPIRY_SOON_DAYS,
): ExpiryLevel {
  if (!Number.isInteger(soonDays) || soonDays < 0) {
    throw new InventoryError("Ambang kedaluwarsa harus bilangan bulat positif.");
  }
  const days = daysUntilExpiry(expiryDate, today);
  if (days < 0) return "expired";
  if (days <= soonDays) return "soon";
  return "ok";
}

export type AdjustmentDirection = 1 | -1;

/** Perubahan stok bertanda: tambah (+) atau kurangi (−). */
export function adjustmentDelta(quantity: number, direction: AdjustmentDirection): number {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new InventoryError("Jumlah penyesuaian harus bilangan bulat lebih dari 0.");
  }
  if (direction !== 1 && direction !== -1) {
    throw new InventoryError("Arah penyesuaian harus +1 (tambah) atau −1 (kurangi).");
  }
  return quantity * direction;
}

/** Sisa batch setelah penyesuaian; menolak hasil negatif. */
export function remainingAfterAdjustment(
  remaining: number,
  quantity: number,
  direction: AdjustmentDirection,
): number {
  if (!Number.isInteger(remaining)) {
    throw new InventoryError("Sisa stok harus bilangan bulat.");
  }
  const next = remaining + adjustmentDelta(quantity, direction);
  if (next < 0) {
    throw new InventoryError(`Stok batch tidak cukup: tersedia ${remaining}, diminta ${quantity}.`);
  }
  return next;
}

const dateOnly = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal harus berformat YYYY-MM-DD");

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} maksimal ${max} karakter`)
    .transform((value) => (value === "" ? null : value))
    .optional()
    .nullable();

/** Terima stok baru: batch + pergerakan `in` dalam satu transaksi RPC. */
export const receiveStockSchema = z.object({
  drug_id: z.uuid("Obat tidak valid"),
  batch_number: optionalText(60, "Nomor batch"),
  expiry_date: dateOnly,
  quantity: z.coerce
    .number()
    .int("Jumlah harus bilangan bulat")
    .positive("Jumlah harus lebih dari 0")
    .max(1_000_000, "Jumlah terlalu besar"),
  unit_cost: z.coerce
    .number()
    .int("Harga satuan harus bilangan bulat rupiah")
    .min(0, "Harga satuan tidak boleh negatif"),
  supplier: optionalText(120, "Pemasok"),
});

export type ReceiveStockInput = z.output<typeof receiveStockSchema>;

/** Penyesuaian stok (stock opname) dengan alasan wajib. */
export const adjustStockSchema = z.object({
  batch_id: z.uuid("Batch tidak valid"),
  quantity: z.coerce
    .number()
    .int("Jumlah harus bilangan bulat")
    .positive("Jumlah harus lebih dari 0")
    .max(1_000_000, "Jumlah terlalu besar"),
  direction: z.coerce.number().pipe(
    z.union([z.literal(1), z.literal(-1)], {
      message: "Arah penyesuaian harus +1 (tambah) atau −1 (kurangi)",
    }),
  ),
  reason: z
    .string()
    .trim()
    .min(3, "Alasan minimal 3 karakter")
    .max(200, "Alasan maksimal 200 karakter"),
});

export type AdjustStockInput = z.output<typeof adjustStockSchema>;

/** Ubah batas minimum stok per obat (memicu peringatan). */
export const minStockSchema = z.object({
  drug_id: z.uuid("Obat tidak valid"),
  min_stock: z.coerce
    .number()
    .int("Batas minimum harus bilangan bulat")
    .min(0, "Batas minimum tidak boleh negatif")
    .max(1_000_000, "Batas minimum terlalu besar"),
});

export type MinStockInput = z.output<typeof minStockSchema>;
