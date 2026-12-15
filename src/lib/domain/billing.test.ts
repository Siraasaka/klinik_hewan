import { describe, expect, it } from "vitest";
import {
  assertInvoiceEditable,
  assertInvoicePayable,
  assertPaymentAmount,
  BillingError,
  drugSaleSchema,
  invoiceItemSchema,
  invoiceItemLabelSchema,
  invoiceItemDisplayName,
  invoiceItemUpdateSchema,
  parseReceiptFormat,
  paymentSchema,
  RECEIPT_FORMATS,
  remainingAmount,
  sanitizeSearch,
  sortForCashier,
  splitInvoiceRows,
} from "./billing";

describe("billing domain", () => {
  describe("paymentSchema", () => {
    it("menerima nominal string rupiah bulat dan method tunai", () => {
      const result = paymentSchema.safeParse({
        amount: "150000",
        method: "cash",
        notes: "  ",
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.amount).toBe(150000);
        expect(result.data.notes).toBeNull();
      }
    });

    it("menerima transfer dan QRIS", () => {
      expect(paymentSchema.safeParse({ amount: 1, method: "transfer" }).success).toBe(true);
      expect(paymentSchema.safeParse({ amount: 1, method: "qris" }).success).toBe(true);
    });

    it("menolak nominal 0, negatif, dan pecahan", () => {
      expect(paymentSchema.safeParse({ amount: 0, method: "cash" }).success).toBe(false);
      expect(paymentSchema.safeParse({ amount: -1000, method: "cash" }).success).toBe(false);
      expect(paymentSchema.safeParse({ amount: 1000.5, method: "cash" }).success).toBe(false);
    });

    it("terima debit/kartu, tolak metode asing", () => {
      expect(paymentSchema.safeParse({ amount: 1000, method: "card" }).success).toBe(true);
      expect(paymentSchema.safeParse({ amount: 1000, method: "bitcoin" }).success).toBe(false);
    });

    it("menolak catatan lebih dari 300 karakter", () => {
      const result = paymentSchema.safeParse({
        amount: 1000,
        method: "cash",
        notes: "x".repeat(301),
      });
      expect(result.success).toBe(false);
    });
  });

  describe("invoiceItemSchema", () => {
    it("menerima item manual yang sah", () => {
      const result = invoiceItemSchema.safeParse({
        description: "Tindakan tambahan",
        unit_price: "25000",
        quantity: "2",
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.unit_price).toBe(25000);
        expect(result.data.quantity).toBe(2);
      }
    });

    it("menolak keterangan terlalu pendek", () => {
      expect(
        invoiceItemSchema.safeParse({ description: "x", unit_price: 1000, quantity: 1 }).success,
      ).toBe(false);
    });

    it("menolak harga negatif dan jumlah 0", () => {
      expect(
        invoiceItemSchema.safeParse({ description: "Obat", unit_price: -1, quantity: 1 }).success,
      ).toBe(false);
      expect(
        invoiceItemSchema.safeParse({ description: "Obat", unit_price: 1000, quantity: 0 }).success,
      ).toBe(false);
    });

    it("update hanya butuh harga dan jumlah", () => {
      expect(invoiceItemUpdateSchema.safeParse({ unit_price: 5000, quantity: 1 }).success).toBe(true);
      expect(invoiceItemUpdateSchema.safeParse({ unit_price: 5000 }).success).toBe(false);
    });
  });

  describe("drugSaleSchema", () => {
    const drugId = "dddddddd-0001-4001-8001-000000000001";

    it("menerima obat, harga, dan jumlah yang sah", () => {
      const result = drugSaleSchema.safeParse({
        drug_id: drugId,
        unit_price: "15000",
        quantity: "2",
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.unit_price).toBe(15000);
        expect(result.data.quantity).toBe(2);
      }
    });

    it("menolak id obat bukan uuid, jumlah 0, dan harga negatif", () => {
      expect(
        drugSaleSchema.safeParse({ drug_id: "obat", unit_price: 1000, quantity: 1 }).success,
      ).toBe(false);
      expect(
        drugSaleSchema.safeParse({ drug_id: drugId, unit_price: 1000, quantity: 0 }).success,
      ).toBe(false);
      expect(
        drugSaleSchema.safeParse({ drug_id: drugId, unit_price: -1, quantity: 1 }).success,
      ).toBe(false);
    });
  });

  describe("invoiceItemLabelSchema", () => {
    it("menerima nama tampilan dan merapikan spasi", () => {
      const result = invoiceItemLabelSchema.safeParse({ label: "  obat penurun demam  " });
      expect(result.success).toBe(true);
      if (result.success) expect(result.data.label).toBe("obat penurun demam");
    });

    it("mengosongkan label berarti kembali ke nama asli", () => {
      const result = invoiceItemLabelSchema.safeParse({ label: "   " });
      expect(result.success).toBe(true);
      if (result.success) expect(result.data.label).toBeNull();
    });

    it("menolak label 1 karakter atau lebih dari 160", () => {
      expect(invoiceItemLabelSchema.safeParse({ label: "x" }).success).toBe(false);
      expect(invoiceItemLabelSchema.safeParse({ label: "x".repeat(161) }).success).toBe(false);
    });
  });

  describe("invoiceItemDisplayName", () => {
    it("memakai label bila ada dan nama asli bila kosong", () => {
      expect(
        invoiceItemDisplayName({ description: "Obat: Paracetamol", label: "Obat penurun demam" }),
      ).toBe("Obat penurun demam");
      expect(invoiceItemDisplayName({ description: "Obat: Paracetamol", label: null })).toBe(
        "Obat: Paracetamol",
      );
    });
  });

  describe("remainingAmount", () => {
    it("menghitung sisa dan tidak pernah negatif", () => {
      expect(remainingAmount({ total: 100000, paid_amount: 40000 })).toBe(60000);
      expect(remainingAmount({ total: 100000, paid_amount: 100000 })).toBe(0);
      expect(remainingAmount({ total: 100000, paid_amount: 120000 })).toBe(0);
    });
  });

  describe("assertInvoicePayable", () => {
    it("mengembalikan sisa untuk invoice terbit", () => {
      expect(assertInvoicePayable({ status: "issued", total: 90000, paid_amount: 0 })).toBe(90000);
    });

    it("mengembalikan sisa untuk invoice sebagian", () => {
      expect(assertInvoicePayable({ status: "partial", total: 90000, paid_amount: 30000 })).toBe(60000);
    });

    it("menolak invoice void", () => {
      expect(() => assertInvoicePayable({ status: "void", total: 90000, paid_amount: 0 })).toThrow(
        BillingError,
      );
    });

    it("menolak invoice lunas", () => {
      expect(() =>
        assertInvoicePayable({ status: "paid", total: 90000, paid_amount: 90000 }),
      ).toThrow(/lunas/i);
    });

    it("menolak invoice tanpa sisa walau status belum paid", () => {
      expect(() =>
        assertInvoicePayable({ status: "issued", total: 90000, paid_amount: 90000 }),
      ).toThrow(/sisa/i);
    });
  });

  describe("assertPaymentAmount", () => {
    it("menerima nominal sama dengan sisa (pelunasan)", () => {
      expect(() => assertPaymentAmount(60000, 60000)).not.toThrow();
    });

    it("menerima pembayaran sebagian", () => {
      expect(() => assertPaymentAmount(25000, 60000)).not.toThrow();
    });

    it("menolak kelebihan bayar", () => {
      expect(() => assertPaymentAmount(60001, 60000)).toThrow(/melebihi/i);
    });

    it("menolak nominal 0 dan pecahan", () => {
      expect(() => assertPaymentAmount(0, 60000)).toThrow(BillingError);
      expect(() => assertPaymentAmount(1000.5, 60000)).toThrow(BillingError);
    });
  });

  describe("assertInvoiceEditable", () => {
    it("mengizinkan invoice terbit tanpa pembayaran", () => {
      expect(() => assertInvoiceEditable({ status: "issued", total: 1, paid_amount: 0 })).not.toThrow();
    });

    it("menolak invoice lunas, void, dan yang sudah dibayar sebagian", () => {
      expect(() => assertInvoiceEditable({ status: "paid", total: 1, paid_amount: 1 })).toThrow(
        BillingError,
      );
      expect(() => assertInvoiceEditable({ status: "void", total: 1, paid_amount: 0 })).toThrow(
        BillingError,
      );
      expect(() =>
        assertInvoiceEditable({ status: "partial", total: 100, paid_amount: 10 }),
      ).toThrow(/pembayaran/i);
    });
  });

  describe("parseReceiptFormat", () => {
    it("default ke 58 mm", () => {
      expect(parseReceiptFormat(undefined)).toBe("58");
      expect(parseReceiptFormat("")).toBe("58");
      expect(parseReceiptFormat("a3")).toBe("58");
    });

    it("menerima 80 mm dan A4; tautan lama A5 jadi A4", () => {
      expect(parseReceiptFormat("80")).toBe("80");
      expect(parseReceiptFormat("a4")).toBe("a4");
      expect(parseReceiptFormat("a5")).toBe("a4");
      expect(RECEIPT_FORMATS.a4.widthMm).toBe(210);
    });
  });

  describe("sanitizeSearch", () => {
    it("membuang karakter yang merusak sintaks or=() PostgREST", () => {
      expect(sanitizeSearch("a,b(c)%d*e\\f")).toBe("a b c d e f");
    });

    it("merapikan spasi dan mengembalikan kosong untuk input sampah", () => {
      expect(sanitizeSearch("  budi   santoso  ")).toBe("budi santoso");
      expect(sanitizeSearch(",,,()%%")).toBe("");
      expect(sanitizeSearch("")).toBe("");
    });
  });

  describe("splitInvoiceRows", () => {
    const RANGE = {
      from: "2026-12-01T00:00:00+07:00",
      to: "2027-01-01T00:00:00+07:00",
    };
    const row = (id: string, status: string, created_at: string) => ({
      id,
      status,
      created_at,
    });

    it("memisahkan invoice periode dan tunggakan lama tanpa duplikat", () => {
      const groups = splitInvoiceRows(
        [
          row("a", "issued", "2024-05-01T09:00:00+07:00"),
          row("b", "partial", "2026-12-15T09:00:00+07:00"),
          row("c", "paid", "2026-11-30T23:00:00+07:00"),
          row("d", "paid", "2026-12-31T23:00:00+07:00"),
          row("e", "void", "2026-12-10T09:00:00+07:00"),
        ],
        RANGE,
      );
      expect(groups.period.map((invoice) => invoice.id)).toEqual(["b", "d"]);
      expect(groups.unpaid.map((invoice) => invoice.id)).toEqual(["a"]);
    });

    it("batas `to` eksklusif dan invoice lunas lama tidak masuk tunggakan", () => {
      const groups = splitInvoiceRows(
        [
          row("late", "paid", "2027-01-01T00:00:00+07:00"),
          row("old", "paid", "2025-01-01T00:00:00+07:00"),
        ],
        RANGE,
      );
      expect(groups.period).toEqual([]);
      expect(groups.unpaid).toEqual([]);
    });
  });

  describe("sortForCashier", () => {
    const row = (id: string, status: string, updated_at: string) => ({ id, status, updated_at });

    it("menaruh yang belum lunas di depan, lalu yang terakhir diubah", () => {
      const sorted = sortForCashier([
        row("a", "paid", "2026-12-02T10:00:00+07:00"),
        row("b", "issued", "2026-11-01T10:00:00+07:00"),
        row("c", "paid", "2026-12-03T10:00:00+07:00"),
        row("d", "partial", "2026-12-01T10:00:00+07:00"),
      ]);
      expect(sorted.map((invoice) => invoice.id)).toEqual(["d", "b", "c", "a"]);
    });

    it("tidak mengubah array asal", () => {
      const rows = [
        row("a", "paid", "2026-12-02T10:00:00+07:00"),
        row("b", "issued", "2026-11-01T10:00:00+07:00"),
      ];
      sortForCashier(rows);
      expect(rows.map((invoice) => invoice.id)).toEqual(["a", "b"]);
    });
  });
});
