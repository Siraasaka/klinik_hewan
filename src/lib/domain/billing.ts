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

export const PAYMENT_METHODS = ["cash", "transfer", "qris"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: "Tunai",
  transfer: "Transfer",
  qris: "QRIS",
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

export type InvoiceItemInput = z.output<typeof invoiceItemSchema>;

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
 * Invoice tampil di daftar kasir bila bukan void dan (belum lunas — kapan pun
 * dibuat, supaya tagihan lama tidak hilang saat filter harian — atau dibuat
 * dalam rentang periode terpilih).
 */
export function isInvoiceListed(
  invoice: InvoiceListing,
  range: { from: string; to: string },
): boolean {
  if (invoice.status === "void") return false;
  if (invoice.status !== "paid") return true;
  const createdAt = Date.parse(invoice.created_at);
  return createdAt >= Date.parse(range.from) && createdAt < Date.parse(range.to);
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

export type ReceiptFormat = "58" | "80" | "a5";

export type ReceiptFormatSpec = {
  key: ReceiptFormat;
  label: string;
  widthMm: number;
  pageSize: string;
};

export const RECEIPT_FORMATS: Record<ReceiptFormat, ReceiptFormatSpec> = {
  "58": { key: "58", label: "58 mm", widthMm: 58, pageSize: "58mm auto" },
  "80": { key: "80", label: "80 mm", widthMm: 80, pageSize: "80mm auto" },
  a5: { key: "a5", label: "A5", widthMm: 148, pageSize: "A5" },
};

/** Format struk tidak dikenal → 58 mm (printer kasir default). */
export function parseReceiptFormat(value: string | undefined | null): ReceiptFormat {
  return value === "80" || value === "a5" ? value : "58";
}
