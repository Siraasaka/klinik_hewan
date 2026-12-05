import { describe, expect, it } from "vitest";
import {
  computeInvoiceTotals,
  formatRupiah,
  formatRupiahCompact,
  MoneyError,
  outstanding,
  toRupiah,
} from "./money";

describe("toRupiah", () => {
  it("menerima bilangan bulat non-negatif", () => {
    expect(toRupiah(215000)).toBe(215000);
    expect(toRupiah(0)).toBe(0);
  });

  it("menolak float dan angka negatif", () => {
    expect(() => toRupiah(1500.5)).toThrow(MoneyError);
    expect(() => toRupiah(-1)).toThrow(MoneyError);
    expect(() => toRupiah(Number.NaN)).toThrow(MoneyError);
  });
});

describe("formatRupiah", () => {
  it("memformat dengan pemisah ribuan Indonesia", () => {
    expect(formatRupiah(4215000).replace(/\u00a0/g, " ")).toBe("Rp 4.215.000");
  });
});

describe("formatRupiahCompact", () => {
  it("meringkas jutaan, ribuan, dan nominal kecil", () => {
    expect(formatRupiahCompact(12_950_000).replace(/\u00a0/g, " ")).toBe("Rp 12,95 jt");
    expect(formatRupiahCompact(425_000).replace(/\u00a0/g, " ")).toBe("Rp 425 rb");
    expect(formatRupiahCompact(500).replace(/\u00a0/g, " ")).toBe("Rp 500");
  });
});

describe("computeInvoiceTotals", () => {
  it("menjumlahkan baris tanpa diskon dan pajak", () => {
    const totals = computeInvoiceTotals([
      { unitPrice: 90000, quantity: 1 },
      { unitPrice: 60000, quantity: 1 },
      { unitPrice: 13000, quantity: 5 },
    ]);
    expect(totals).toEqual({ subtotal: 215000, discount: 0, tax: 0, total: 215000 });
  });

  it("menerapkan diskon lalu pajak", () => {
    const totals = computeInvoiceTotals(
      [{ unitPrice: 100000, quantity: 2, discount: 20000 }],
      { taxPercent: 10 },
    );
    expect(totals.subtotal).toBe(200000);
    expect(totals.discount).toBe(20000);
    expect(totals.tax).toBe(18000);
    expect(totals.total).toBe(198000);
  });

  it("menolak diskon melebihi subtotal", () => {
    expect(() =>
      computeInvoiceTotals([{ unitPrice: 1000, quantity: 1, discount: 2000 }]),
    ).toThrow(MoneyError);
  });
});

describe("outstanding", () => {
  it("menghitung sisa tagihan setelah DP", () => {
    expect(outstanding(215000, [100000])).toBe(115000);
    expect(outstanding(215000, [100000, 115000])).toBe(0);
    expect(outstanding(215000, [300000])).toBe(0);
  });
});
