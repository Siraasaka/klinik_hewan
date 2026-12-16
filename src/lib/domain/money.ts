
export class MoneyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MoneyError";
  }
}

export function toRupiah(value: number): number {
  if (!Number.isFinite(value) || !Number.isInteger(value)) {
    throw new MoneyError(`Nominal rupiah harus bilangan bulat, diterima: ${value}`);
  }
  if (value < 0) throw new MoneyError("Nominal rupiah tidak boleh negatif");
  return value;
}

export function formatRupiah(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(toRupiah(value));
}

export function formatRupiahCompact(value: number): string {
  const amount = toRupiah(value);
  const short = (divisor: number) =>
    (amount / divisor).toLocaleString("id-ID", { maximumFractionDigits: 2 });
  if (amount >= 1_000_000_000) return `Rp ${short(1_000_000_000)} M`;
  if (amount >= 1_000_000) return `Rp ${short(1_000_000)} jt`;
  if (amount >= 1_000) return `Rp ${Math.round(amount / 1_000)} rb`;
  return `Rp ${amount}`;
}

export type InvoiceLine = {
  unitPrice: number;
  quantity: number;
  discount?: number;
};

export type InvoiceTotals = {
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
};

export function computeInvoiceTotals(
  lines: readonly InvoiceLine[],
  opts: { taxPercent?: number } = {},
): InvoiceTotals {
  let subtotal = 0;
  let discount = 0;

  for (const line of lines) {
    if (!Number.isInteger(line.quantity) || line.quantity < 0) {
      throw new MoneyError("Jumlah item harus bilangan bulat >= 0");
    }
    subtotal += toRupiah(line.unitPrice) * line.quantity;
    discount += toRupiah(line.discount ?? 0);
  }

  if (discount > subtotal) throw new MoneyError("Diskon melebihi subtotal");

  const taxable = subtotal - discount;
  const taxPercent = opts.taxPercent ?? 0;
  if (taxPercent < 0 || taxPercent > 100) throw new MoneyError("Persentase pajak tidak valid");

  const tax = Math.round((taxable * taxPercent) / 100);

  return { subtotal, discount, tax, total: taxable + tax };
}

export function outstanding(total: number, paidAmounts: readonly number[]): number {
  const paid = paidAmounts.reduce((sum, p) => sum + toRupiah(p), 0);
  return Math.max(0, toRupiah(total) - paid);
}
