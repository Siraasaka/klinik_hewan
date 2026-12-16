import { describe, expect, it } from "vitest";

import { cartItemSchema } from "./cart";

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
});
