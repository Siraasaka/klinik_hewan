/**
 * Domain kasir — tanpa I/O.
 *
 * ATURAN:
 * - Semua nominal integer rupiah (bigint di DB). Tidak ada float.
 * - Invoice hanya bisa dibayar bila belum void/lunas dan masih ada sisa.
 * - Pembayaran tidak boleh melebihi sisa tagihan.
 * - `paid` tidak pernah ditetapkan manual: status invoice mengikuti payments
 *   (trigger DB) dan kunjungan `paid` wajib punya invoice lunas (trigger DB).
 * - Item invoice hanya boleh diubah sebelum ada pembayaran.
 * - Nama tampilan (`label`) boleh diubah semua staf; nama asli (`description`)
 *   tidak berubah dan tetap dipakai laporan/farmasi.
 */

import { z } from "zod";
import { outstanding, toRupiah } from "./money";

export class BillingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BillingError";
  }
}

export const INVOICE_STATUSES = ["draft", "issued", "partial", "paid", "void"] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const INVOICE_STATUS_LABEL: Record<InvoiceStatus, string> = {
  draft: "Draft",
  issued: "Terbit",
  partial: "Sebagian",
  paid: "Lunas",
  void: "Dibatalkan",
};

export const PAYMENT_METHODS = ["cash", "qris", "card", "transfer"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: "Tunai",
  qris: "QRIS",
  card: "Debit/Kartu",
  transfer: "Transfer",
};

export const paymentSchema = z.object({
  amount: z.coerce
    .number()
    .int("Nominal harus bilangan bulat rupiah")
    .positive("Nominal pembayaran harus lebih dari 0"),
  method: z.enum(PAYMENT_METHODS, { message: "Metode pembayaran tidak dikenal" }),
  notes: z
    .string()
    .trim()
    .max(300, "Catatan maksimal 300 karakter")
    .transform((value) => (value === "" ? null : value))
    .optional()
    .nullable(),
});

export type PaymentInput = z.output<typeof paymentSchema>;

export const invoiceItemSchema = z.object({
  description: z
    .string()
    .trim()
    .min(2, "Keterangan minimal 2 karakter")
    .max(160, "Keterangan maksimal 160 karakter"),
  unit_price: z.coerce
    .number()
    .int("Harga harus bilangan bulat rupiah")
    .min(0, "Harga tidak boleh negatif"),
  quantity: z.coerce
    .number()
    .int("Jumlah harus bilangan bulat")
    .min(1, "Jumlah minimal 1")
    .max(999, "Jumlah maksimal 999"),
});

export const invoiceItemUpdateSchema = invoiceItemSchema.pick({
  unit_price: true,
  quantity: true,
});

/** Penjualan obat manual: obat + harga + jumlah. Stok dipotong oleh RPC. */
export const drugSaleSchema = invoiceItemUpdateSchema.extend({
  drug_id: z.string().uuid("Obat tidak valid"),
});

export type InvoiceItemInput = z.output<typeof invoiceItemSchema>;
export type DrugSaleInput = z.output<typeof drugSaleSchema>;

/** Nama tampilan item: kosong = pakai nama asli (`description`). */
export const invoiceItemLabelSchema = z.object({
  label: z
    .string()
    .trim()
    .max(160, "Nama tampilan maksimal 160 karakter")
    .transform((value) => (value === "" ? null : value))
    .refine((value) => value === null || value.length >= 2, {
      message: "Nama tampilan minimal 2 karakter",
    }),
});

/** Nama yang tampil di struk & portal; cadangan ke nama asli. */
export function invoiceItemDisplayName(item: {
  description: string;
  label: string | null;
}): string {
  return item.label ?? item.description;
}

export type InvoiceLike = {
  status: string;
  total: number;
  paid_amount: number;
};

/** Sisa tagihan; tidak pernah negatif. */
export function remainingAmount(invoice: Pick<InvoiceLike, "total" | "paid_amount">): number {
  return outstanding(invoice.total, [invoice.paid_amount]);
}

/** Status invoice yang masih harus ditagih: belum lunas dan tidak dibatalkan. */
export const UNPAID_INVOICE_STATUSES = ["draft", "issued", "partial"] as const;

export type InvoiceListing = {
  status: string;
  created_at: string;
};

/**
 * Pencarian bebas yang aman untuk `or=()` PostgREST: buang koma/kurung/wildcard
 * yang merusak sintaks filter, rapikan spasi. Kosong = pencarian diabaikan.
 */
export function sanitizeSearch(value: string): string {
  return value
    .replace(/[,()%*\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export type InvoiceGroups<T> = {
  /** Invoice yang dibuat dalam rentang periode (void sudah dibuang). */
  period: T[];
  /** Belum lunas di luar rentang — tagihan lama tidak hilang saat filter harian. */
  unpaid: T[];
};

/**
 * Bagi daftar kasir jadi dua kelompok tanpa duplikat: invoice periode berjalan,
 * lalu tunggakan dari periode lain. Invoice void tidak pernah tampil.
 */
export function splitInvoiceRows<T extends InvoiceListing>(
  rows: readonly T[],
  range: { from: string; to: string },
): InvoiceGroups<T> {
  const from = Date.parse(range.from);
  const to = Date.parse(range.to);
  const groups: InvoiceGroups<T> = { period: [], unpaid: [] };
  for (const invoice of rows) {
    if (invoice.status === "void") continue;
    const createdAt = Date.parse(invoice.created_at);
    if (createdAt >= from && createdAt < to) groups.period.push(invoice);
    else if (invoice.status !== "paid") groups.unpaid.push(invoice);
  }
  return groups;
}

/** Urutan daftar kasir: yang belum lunas lebih dulu, lalu yang terakhir diubah. */
export function sortForCashier<T extends { status: string; updated_at: string }>(
  invoices: readonly T[],
): T[] {
  const rank = (invoice: T) => (invoice.status === "paid" ? 1 : 0);
  return [...invoices].sort(
    (a, b) => rank(a) - rank(b) || Date.parse(b.updated_at) - Date.parse(a.updated_at),
  );
}

/** Invoice bisa menerima pembayaran baru? */
export function assertInvoicePayable(invoice: InvoiceLike): number {
  if (invoice.status === "void") {
    throw new BillingError("Invoice sudah dibatalkan.");
  }
  if (invoice.status === "paid") {
    throw new BillingError("Invoice sudah lunas.");
  }
  const remaining = remainingAmount(invoice);
  if (remaining <= 0) {
    throw new BillingError("Tidak ada sisa tagihan.");
  }
  return remaining;
}

/** Nominal pembayaran harus > 0 dan tidak melebihi sisa. */
export function assertPaymentAmount(amount: number, remaining: number): void {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new BillingError("Nominal pembayaran harus bilangan bulat lebih dari 0.");
  }
  toRupiah(amount);
  toRupiah(remaining);
  if (amount > remaining) {
    throw new BillingError(`Nominal melebihi sisa tagihan (${remaining}).`);
  }
}

/** Item invoice hanya boleh diubah sebelum ada pembayaran / invoice ditutup. */
export function assertInvoiceEditable(invoice: InvoiceLike): void {
  if (invoice.status === "paid" || invoice.status === "void") {
    throw new BillingError("Invoice yang sudah lunas/dibatalkan tidak bisa diubah.");
  }
  if (invoice.paid_amount > 0) {
    throw new BillingError("Item invoice tidak bisa diubah setelah ada pembayaran.");
  }
}

/** Ringkas = struk printer thermal/HP; A4 = invoice penuh (alur Krelos). */
export type ReceiptFormat = "58" | "80" | "a4";

export type ReceiptFormatSpec = {
  key: ReceiptFormat;
  label: string;
  widthMm: number;
  pageSize: string;
};

export const RECEIPT_FORMATS: Record<ReceiptFormat, ReceiptFormatSpec> = {
  "58": { key: "58", label: "Ringkas 58 mm", widthMm: 58, pageSize: "58mm auto" },
  "80": { key: "80", label: "Ringkas 80 mm", widthMm: 80, pageSize: "80mm auto" },
  a4: { key: "a4", label: "A4", widthMm: 210, pageSize: "A4" },
};

/** Format tidak dikenal → 58 mm (printer kasir default). Tautan lama `a5` dibuka sebagai A4. */
export function parseReceiptFormat(value: string | undefined | null): ReceiptFormat {
  if (value === "a5") return "a4";
  return value === "80" || value === "a4" ? value : "58";
}
