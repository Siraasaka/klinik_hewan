import { describe, expect, it } from "vitest";
import { parseRupiahInput, planPriceChange, serviceSchema } from "./service";

describe("parseRupiahInput", () => {
  it("menerima format ribuan", () => expect(parseRupiahInput("150.000")).toBe(150000));
  it("menolak desimal, negatif, kosong", () => {
    expect(parseRupiahInput("150,5")).toBeNull();
    expect(parseRupiahInput("-5000")).toBeNull();
    expect(parseRupiahInput("")).toBeNull();
  });
});

describe("serviceSchema", () => {
  const ok = { code: "periksa-umum", name: "Periksa", category: "konsultasi", duration_minutes: "20", description: "" };
  it("valid", () => expect(serviceSchema.safeParse(ok).success).toBe(true));
  it("menolak durasi 0, kode jelek, kategori asing", () => {
    expect(serviceSchema.safeParse({ ...ok, duration_minutes: "0" }).success).toBe(false);
    expect(serviceSchema.safeParse({ ...ok, code: "periksa umum" }).success).toBe(false);
    expect(serviceSchema.safeParse({ ...ok, category: "Medis" }).success).toBe(false);
  });
});

describe("planPriceChange", () => {
  const today = "2026-11-29";
  it("tolak tanggal lampau", () => expect(() => planPriceChange([], "2026-11-28", today)).toThrow());
  it("tanpa tarif → insert", () => expect(planPriceChange([], today, today)).toEqual({ kind: "insert" }));
  it("hari sama → update", () =>
    expect(planPriceChange([{ id: "a", price: 1, valid_from: today, valid_to: null }], today, today)).toEqual({ kind: "update", id: "a" }));
  it("tutup tarif lama sehari sebelumnya", () =>
    expect(planPriceChange([{ id: "a", price: 1, valid_from: "2026-01-01", valid_to: null }], "2026-12-01", today)).toEqual({
      kind: "insert",
      close: { id: "a", valid_to: "2026-11-30" },
    }));
  it("tarif lama mulai kemarin → tutup di hari baru (CHECK valid_to > valid_from)", () =>
    expect(planPriceChange([{ id: "a", price: 1, valid_from: "2026-11-28", valid_to: null }], today, today)).toEqual({
      kind: "insert",
      close: { id: "a", valid_to: today },
    }));
});
