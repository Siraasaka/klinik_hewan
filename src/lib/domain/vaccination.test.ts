import { describe, expect, it } from "vitest";
import { vaccinationDate, vaccinationSchema } from "./vaccination";

const valid = {
  pet_id: "11111111-1111-4111-8111-111111111111",
  program_id: "22222222-2222-4222-8222-222222222222",
  administered_on: "2026-11-26",
};

describe("vaccination domain", () => {
  it("menerima pencatatan minimal dan field opsional", () => {
    expect(vaccinationSchema.parse({ ...valid, batch_id: "", certificate_number: " V-1 ", notes: " sehat " })).toMatchObject({
      ...valid,
      certificate_number: "V-1",
      notes: "sehat",
    });
  });

  it("menolak ID, tanggal, dan teks yang tidak valid", () => {
    expect(vaccinationSchema.safeParse({ ...valid, pet_id: "bukan-uuid" }).success).toBe(false);
    expect(vaccinationSchema.safeParse({ ...valid, administered_on: "26-11-2026" }).success).toBe(false);
    expect(vaccinationSchema.safeParse({ ...valid, notes: "x".repeat(1001) }).success).toBe(false);
  });

  it("menolak tanggal kalender yang tidak ada", () => {
    expect(() => vaccinationDate("2026-02-29")).toThrow("Tanggal vaksin tidak valid.");
    expect(() => vaccinationDate("2026-11-26")).not.toThrow();
  });
});
