import { describe, expect, it } from "vitest";
import {
  adjustStockSchema,
  adjustmentDelta,
  daysUntilExpiry,
  expiryLevel,
  InventoryError,
  minStockSchema,
  receiveStockSchema,
  remainingAfterAdjustment,
  sellPriceSchema,
  stockLevel,
} from "./inventory";

const DRUG_ID = "11111111-1111-4111-8111-111111111111";
const BATCH_ID = "22222222-2222-4222-8222-222222222222";

describe("inventory domain", () => {
  describe("stockLevel", () => {
    it("menandai habis saat stok nol atau negatif", () => {
      expect(stockLevel(0, 5)).toBe("out");
      expect(stockLevel(-2, 5)).toBe("out");
    });

    it("menandai rendah saat stok di bawah atau sama dengan batas minimum", () => {
      expect(stockLevel(1, 5)).toBe("low");
      expect(stockLevel(5, 5)).toBe("low");
    });

    it("menandai aman saat stok di atas batas minimum", () => {
      expect(stockLevel(6, 5)).toBe("ok");
      expect(stockLevel(1, 0)).toBe("ok");
    });

    it("menolak angka pecahan dan batas minimum negatif", () => {
      expect(() => stockLevel(1.5, 5)).toThrow(InventoryError);
      expect(() => stockLevel(10, -1)).toThrow(InventoryError);
    });
  });

  describe("expiryLevel", () => {
    it("menghitung selisih hari", () => {
      expect(daysUntilExpiry("2026-12-31", "2026-12-01")).toBe(30);
      expect(daysUntilExpiry("2026-11-30", "2026-12-01")).toBe(-1);
    });

    it("menandai batch lewat, hampir, dan aman", () => {
      expect(expiryLevel("2026-11-30", "2026-12-01")).toBe("expired");
      expect(expiryLevel("2026-12-01", "2026-12-01")).toBe("soon");
      expect(expiryLevel("2027-01-30", "2026-12-01")).toBe("soon");
      expect(expiryLevel("2027-01-31", "2026-12-01")).toBe("ok");
    });

    it("menolak tanggal tidak valid", () => {
      expect(() => expiryLevel("2026-13-01", "2026-12-01")).toThrow(InventoryError);
      expect(() => expiryLevel("01-12-2026", "2026-12-01")).toThrow(InventoryError);
    });
  });

  describe("adjustmentDelta", () => {
    it("menambah dan mengurangi sesuai arah", () => {
      expect(adjustmentDelta(5, 1)).toBe(5);
      expect(adjustmentDelta(5, -1)).toBe(-5);
    });

    it("menolak jumlah nol/negatif/pecahan dan arah lain", () => {
      expect(() => adjustmentDelta(0, 1)).toThrow(InventoryError);
      expect(() => adjustmentDelta(-3, 1)).toThrow(InventoryError);
      expect(() => adjustmentDelta(2.5, 1)).toThrow(InventoryError);
      expect(() => adjustmentDelta(2, 0 as 1)).toThrow(InventoryError);
    });
  });

  describe("remainingAfterAdjustment", () => {
    it("mengembalikan sisa baru", () => {
      expect(remainingAfterAdjustment(10, 5, 1)).toBe(15);
      expect(remainingAfterAdjustment(10, 5, -1)).toBe(5);
      expect(remainingAfterAdjustment(10, 10, -1)).toBe(0);
    });

    it("menolak pengurangan melebihi sisa", () => {
      expect(() => remainingAfterAdjustment(3, 5, -1)).toThrow(InventoryError);
    });
  });

  describe("receiveStockSchema", () => {
    it("menerima input sah dan mengubah teks kosong menjadi null", () => {
      const result = receiveStockSchema.safeParse({
        drug_id: DRUG_ID,
        batch_number: "  ",
        expiry_date: "2027-06-30",
        quantity: "120",
        unit_cost: "4500",
        supplier: "",
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.quantity).toBe(120);
        expect(result.data.unit_cost).toBe(4500);
        expect(result.data.batch_number).toBeNull();
        expect(result.data.supplier).toBeNull();
      }
    });

    it("menolak jumlah nol, harga negatif, dan tanggal salah format", () => {
      const base = {
        drug_id: DRUG_ID,
        batch_number: "A1",
        expiry_date: "2027-06-30",
        quantity: 10,
        unit_cost: 1000,
      };
      expect(receiveStockSchema.safeParse({ ...base, quantity: 0 }).success).toBe(false);
      expect(receiveStockSchema.safeParse({ ...base, unit_cost: -1 }).success).toBe(false);
      expect(receiveStockSchema.safeParse({ ...base, expiry_date: "30-06-2027" }).success).toBe(false);
    });

    it("menolak obat dengan id bukan uuid", () => {
      const result = receiveStockSchema.safeParse({
        drug_id: "obat-1",
        expiry_date: "2027-06-30",
        quantity: 1,
        unit_cost: 0,
      });
      expect(result.success).toBe(false);
    });
  });

  describe("adjustStockSchema", () => {
    it("menerima penyesuaian tambah dan kurangi", () => {
      const plus = adjustStockSchema.safeParse({
        batch_id: BATCH_ID,
        quantity: "4",
        direction: "1",
        reason: "Stock opname",
      });
      const minus = adjustStockSchema.safeParse({
        batch_id: BATCH_ID,
        quantity: 4,
        direction: "-1",
        reason: "Rusak saat penyimpanan",
      });
      expect(plus.success).toBe(true);
      expect(minus.success).toBe(true);
      if (plus.success) expect(plus.data.direction).toBe(1);
      if (minus.success) expect(minus.data.direction).toBe(-1);
    });

    it("menolak arah selain +1/−1 dan alasan kosong", () => {
      const base = { batch_id: BATCH_ID, quantity: 2, reason: "Stock opname" };
      expect(adjustStockSchema.safeParse({ ...base, direction: 0 }).success).toBe(false);
      expect(adjustStockSchema.safeParse({ ...base, direction: 2 }).success).toBe(false);
      expect(adjustStockSchema.safeParse({ ...base, direction: 1, reason: " " }).success).toBe(false);
    });

    it("menolak jumlah nol atau pecahan", () => {
      const base = { batch_id: BATCH_ID, direction: 1, reason: "Stock opname" };
      expect(adjustStockSchema.safeParse({ ...base, quantity: 0 }).success).toBe(false);
      expect(adjustStockSchema.safeParse({ ...base, quantity: 1.5 }).success).toBe(false);
    });
  });

  describe("minStockSchema", () => {
    it("menerima batas minimum nol", () => {
      expect(minStockSchema.safeParse({ drug_id: DRUG_ID, min_stock: "0" }).success).toBe(true);
    });

    it("menolak batas negatif", () => {
      expect(minStockSchema.safeParse({ drug_id: DRUG_ID, min_stock: -1 }).success).toBe(false);
    });
  });

  describe("sellPriceSchema", () => {
    it("menerima harga jual nol dan positif", () => {
      expect(sellPriceSchema.safeParse({ drug_id: DRUG_ID, sell_price: "0" }).success).toBe(true);
      expect(sellPriceSchema.safeParse({ drug_id: DRUG_ID, sell_price: "35000" }).success).toBe(true);
    });

    it("menolak harga negatif dan pecahan", () => {
      expect(sellPriceSchema.safeParse({ drug_id: DRUG_ID, sell_price: -1 }).success).toBe(false);
      expect(sellPriceSchema.safeParse({ drug_id: DRUG_ID, sell_price: "1.5" }).success).toBe(false);
    });
  });
});
