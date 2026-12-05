import { describe, expect, it } from "vitest";
import {
  buildRevenueView,
  resolveRevenuePeriod,
  revenuePeriodLabel,
  topSlices,
  type RevenuePaymentInput,
} from "./revenue-view";

const services = [
  { id: "s1", name: "Vaksinasi" },
  { id: "s2", name: "Grooming" },
];
const doctors = [{ id: "d1", full_name: "dr. Sari" }];

function payment(overrides: Partial<RevenuePaymentInput> = {}): RevenuePaymentInput {
  return {
    payment_id: "p1",
    invoice_id: "i1",
    invoice_number: "INV-1",
    service_id: "s1",
    doctor_id: "d1",
    amount: 100_000,
    method: "qris",
    paid_at: "2026-11-05T10:00:00+07:00",
    drugs: [{ name: "Amoxicillin", quantity: 2 }],
    ...overrides,
  };
}

function view(payments: RevenuePaymentInput[], query?: string) {
  return buildRevenueView({
    mode: "month",
    value: "2026-11",
    from: "2026-11-01",
    to: "2026-11-30",
    query,
    payments,
    services,
    doctors,
  });
}

describe("resolveRevenuePeriod", () => {
  it("default bulanan, bukan harian", () => {
    expect(resolveRevenuePeriod({}, "2026-12-05")).toEqual({
      mode: "month",
      value: "2026-12",
    });
  });

  it("membaca mode tahun dan harian dari URL lama", () => {
    expect(resolveRevenuePeriod({ mode: "year", year: "2025" })).toEqual({
      mode: "year",
      value: "2025",
    });
    expect(resolveRevenuePeriod({ mode: "day", date: "2026-11-05" })).toEqual({
      mode: "day",
      value: "2026-11-05",
    });
  });

  it("jatuh ke periode berjalan bila nilai rusak", () => {
    expect(resolveRevenuePeriod({ mode: "month", month: "2026-13" }, "2026-12-05")).toEqual({
      mode: "month",
      value: "2026-12",
    });
    expect(resolveRevenuePeriod({ mode: "day", date: "2026-02-30" }, "2026-12-05")).toEqual({
      mode: "day",
      value: "2026-12-05",
    });
  });
});

describe("revenuePeriodLabel", () => {
  it("menulis label periode dalam bahasa Indonesia", () => {
    expect(revenuePeriodLabel("day", "2026-11-05")).toBe("5 November 2026");
    expect(revenuePeriodLabel("month", "2026-11")).toBe("November 2026");
    expect(revenuePeriodLabel("year", "2026")).toBe("Tahun 2026");
  });
});

describe("buildRevenueView", () => {
  it("menghitung total, jumlah, dan rata-rata dari pembayaran", () => {
    const result = view([
      payment(),
      payment({
        payment_id: "p2",
        invoice_id: "i2",
        invoice_number: "INV-2",
        service_id: "s2",
        doctor_id: null,
        amount: 50_000,
        method: "cash",
        paid_at: "2026-11-06T10:00:00+07:00",
        drugs: [],
      }),
    ]);

    expect(result.total).toBe(150_000);
    expect(result.count).toBe(2);
    expect(result.average).toBe(75_000);
  });

  it("mencari invoice, layanan, dokter, metode, dan obat", () => {
    const payments = [
      payment(),
      payment({
        payment_id: "p2",
        invoice_id: "i2",
        invoice_number: "INV-2",
        service_id: "s2",
        doctor_id: null,
        amount: 50_000,
        method: "cash",
        paid_at: "2026-11-06T10:00:00+07:00",
        drugs: [],
      }),
    ];

    expect(view(payments, "inv-2").count).toBe(1);
    expect(view(payments, "grooming").count).toBe(1);
    expect(view(payments, "sari").count).toBe(1);
    expect(view(payments, "tunai").count).toBe(1);
    expect(view(payments, "amoxicillin").total).toBe(100_000);
    expect(view(payments, "tidak-ada").count).toBe(0);
    expect(view(payments, "inv-2").hasRemovableFilters).toBe(true);
  });

  it("mengisi hari tanpa transaksi dengan nol", () => {
    const result = view([payment()]);

    expect(result.trend).toHaveLength(30);
    expect(result.trend[0]).toMatchObject({ period: "2026-11-01", total: 0, count: 0 });
    expect(result.trend[4]).toMatchObject({ period: "2026-11-05", total: 100_000, count: 1 });
  });

  it("mengisi dua belas bulan untuk mode tahunan", () => {
    const result = buildRevenueView({
      mode: "year",
      value: "2026",
      from: "2026-01-01",
      to: "2026-12-31",
      payments: [payment()],
      services,
      doctors,
    });

    expect(result.trend).toHaveLength(12);
    expect(result.trend[10]).toMatchObject({ period: "2026-11", total: 100_000, count: 1 });
  });

  it("tidak membuat tren untuk mode harian", () => {
    const result = buildRevenueView({
      mode: "day",
      value: "2026-11-05",
      from: "2026-11-05",
      to: "2026-11-05",
      payments: [payment()],
      services,
      doctors,
    });

    expect(result.trend).toEqual([]);
  });

  it("menghitung obat sekali meski invoice dibayar bertahap", () => {
    const result = view([
      payment(),
      payment({ payment_id: "p2", amount: 25_000 }),
    ]);

    expect(result.count).toBe(2);
    expect(result.total).toBe(125_000);
    expect(result.drugs).toEqual([
      { name: "Amoxicillin", quantity: 2, share: 100 },
    ]);
  });

  it("mengelompokkan layanan dan obat, lima teratas plus Lainnya", () => {
    const sevenServices = Array.from({ length: 7 }, (_, index) => ({
      id: `s${index}`,
      name: `Layanan ${index}`,
    }));
    const many = Array.from({ length: 7 }, (_, index) =>
      payment({
        payment_id: `p${index}`,
        invoice_id: `i${index}`,
        invoice_number: `INV-${index}`,
        service_id: `s${index}`,
        amount: (index + 1) * 10_000,
        drugs: [{ name: `Obat ${index}`, quantity: index + 1 }],
      }),
    );
    const result = buildRevenueView({
      mode: "month",
      value: "2026-11",
      from: "2026-11-01",
      to: "2026-11-30",
      payments: many,
      services: sevenServices,
      doctors,
    });

    expect(result.services).toHaveLength(6);
    expect(result.services.at(-1)?.name).toBe("Lainnya");
    expect(result.services.at(-1)?.total).toBe(30_000);
    expect(result.services[0]?.share).toBeGreaterThan(0);
    expect(result.drugs).toHaveLength(6);
    expect(result.drugs.at(-1)?.name).toBe("Lainnya");
    expect(result.drugs.at(-1)?.quantity).toBe(3);
  });
});

describe("topSlices", () => {
  it("menjumlahkan sisa potongan ke Lainnya", () => {
    const totals = new Map([
      ["a", 70],
      ["b", 60],
      ["c", 50],
      ["d", 40],
      ["e", 30],
      ["f", 20],
      ["g", 10],
    ]);

    expect(topSlices(totals)).toEqual([
      { name: "a", value: 70 },
      { name: "b", value: 60 },
      { name: "c", value: 50 },
      { name: "d", value: 40 },
      { name: "e", value: 30 },
      { name: "Lainnya", value: 30 },
    ]);
  });
});
