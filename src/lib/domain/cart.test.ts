import { describe, expect, it } from "vitest";

import { cartItemEditSchema, cartItemSchema, isStockShort } from "./cart";

const base = {
  description: "Tindakan: cek darah",
  quantity: "1",
  ref_type: "manual",
  ref_id: "",
};

describe("cartItemSchema", () => {
  it("menerima item gratis (harga 0)", () => {
    const parsed = cartItemSchema.parse({ ...base, unit_price: "0" });
    expect(parsed.unit_price).toBe(0);
    expect(parsed.ref_id).toBeNull();
  });

  it("menerima item katalog dengan referensi", () => {
    const ref = "3f7c1b40-1c0e-4b7c-9a2f-1a2b3c4d5e6f";
    const parsed = cartItemSchema.parse({
      ...base,
      description: "Konsultasi dokter",
      unit_price: "150000",
      ref_type: "service",
      ref_id: ref,
    });
    expect(parsed.ref_id).toBe(ref);
    expect(parsed.unit_price).toBe(150_000);
  });

  it("menolak harga negatif dan jumlah nol", () => {
    expect(cartItemSchema.safeParse({ ...base, unit_price: "-1" }).success).toBe(false);
    expect(cartItemSchema.safeParse({ ...base, unit_price: "1000", quantity: "0" }).success).toBe(false);
  });

  it("menolak harga pecahan dan jenis item asing", () => {
    expect(cartItemSchema.safeParse({ ...base, unit_price: "1500.5" }).success).toBe(false);
    expect(cartItemSchema.safeParse({ ...base, unit_price: "1000", ref_type: "lainnya" }).success).toBe(false);
  });

  it("label kosong menjadi null dan label satu huruf ditolak", () => {
    expect(cartItemSchema.parse({ ...base, unit_price: "1000", label: "" }).label).toBeNull();
    expect(cartItemSchema.parse({ ...base, unit_price: "1000", label: "Cek darah" }).label).toBe("Cek darah");
    expect(cartItemSchema.safeParse({ ...base, unit_price: "1000", label: "A" }).success).toBe(false);
  });
});

describe("cartItemEditSchema", () => {
  it("menerima harga dan jumlah baru termasuk harga 0", () => {
    expect(cartItemEditSchema.parse({ unit_price: "0", quantity: "2" })).toEqual({
      unit_price: 0,
      quantity: 2,
    });
  });

  it("menolak harga negatif dan jumlah nol", () => {
    expect(cartItemEditSchema.safeParse({ unit_price: "-1", quantity: "1" }).success).toBe(false);
    expect(cartItemEditSchema.safeParse({ unit_price: "1000", quantity: "0" }).success).toBe(false);
  });
});

describe("isStockShort", () => {
  it("stok 0 selalu kurang", () => {
    expect(isStockShort(0, 0, 1)).toBe(true);
  });

  it("stok kurang dari jumlah di keranjang ditambah diminta", () => {
    expect(isStockShort(2, 1, 2)).toBe(true);
    expect(isStockShort(2, 3, 0)).toBe(true);
  });

  it("stok pas tidak kurang", () => {
    expect(isStockShort(3, 1, 2)).toBe(false);
    expect(isStockShort(3, 3, 0)).toBe(false);
  });

  it("stok cukup tidak kurang", () => {
    expect(isStockShort(10, 1, 2)).toBe(false);
  });
});
