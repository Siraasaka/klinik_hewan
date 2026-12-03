import { describe, it, expect } from "vitest";
import {
  prescriptionItemDraftSchema,
  prescriptionItemFinalSchema,
  assertVet,
  assertVisitForPrescription,
  assertPrescriptionTransition,
  assertPrescriptionNotEmpty,
  assertAllItemsApproved,
  assertCanDispense,
  assertPrescriptionDispensable,
  findDrugAllergyConflicts,
  calculateTotalQuantity,
  formatPrescriptionItem,
  PrescriptionError,
} from "./prescription";

const VALID_DRUG_ID = "550e8400-e29b-41d4-a716-446655440000";

describe("prescription domain", () => {
  describe("prescriptionItemDraftSchema", () => {
    it("accepts valid draft item without approved_dose_mg", () => {
      const result = prescriptionItemDraftSchema.safeParse({
        drug_id: VALID_DRUG_ID,
        calculated_dose_mg: 20.5,
        frequency: "2×1",
        duration_days: 5,
        quantity: 10,
        instructions: "Sesudah makan",
      });
      expect(result.success).toBe(true);
    });

    it("accepts draft item with approved_dose_mg", () => {
      const result = prescriptionItemDraftSchema.safeParse({
        drug_id: VALID_DRUG_ID,
        calculated_dose_mg: 20.5,
        approved_dose_mg: 20.5,
        approved_dose_ml: 0.41,
        frequency: "2×1",
        duration_days: 5,
        quantity: 10,
        instructions: "Sesudah makan",
      });
      expect(result.success).toBe(true);
    });

    it("rejects missing drug_id", () => {
      const result = prescriptionItemDraftSchema.safeParse({
        frequency: "1×1",
        duration_days: 3,
        quantity: 3,
      });
      expect(result.success).toBe(false);
    });

    it("rejects missing frequency", () => {
      const result = prescriptionItemDraftSchema.safeParse({
        drug_id: VALID_DRUG_ID,
        duration_days: 3,
        quantity: 3,
      });
      expect(result.success).toBe(false);
    });

    it("rejects duration_days <= 0", () => {
      const result = prescriptionItemDraftSchema.safeParse({
        drug_id: VALID_DRUG_ID,
        frequency: "1×1",
        duration_days: 0,
        quantity: 3,
      });
      expect(result.success).toBe(false);
    });

    it("rejects quantity <= 0", () => {
      const result = prescriptionItemDraftSchema.safeParse({
        drug_id: VALID_DRUG_ID,
        frequency: "1×1",
        duration_days: 3,
        quantity: 0,
      });
      expect(result.success).toBe(false);
    });

    it("trims and transforms empty instructions to null", () => {
      const result = prescriptionItemDraftSchema.safeParse({
        drug_id: VALID_DRUG_ID,
        frequency: "1×1",
        duration_days: 3,
        quantity: 3,
        instructions: "   ",
      });
      expect(result.success).toBe(true);
      if (result.success) expect(result.data.instructions).toBeNull();
    });
  });

  describe("prescriptionItemFinalSchema", () => {
    it("accepts valid final item with approved_dose_mg", () => {
      const result = prescriptionItemFinalSchema.safeParse({
        drug_id: VALID_DRUG_ID,
        approved_dose_mg: 100,
        frequency: "1×1",
        duration_days: 3,
        quantity: 3,
      });
      expect(result.success).toBe(true);
    });

    it("rejects missing approved_dose_mg", () => {
      const result = prescriptionItemFinalSchema.safeParse({
        drug_id: VALID_DRUG_ID,
        frequency: "1×1",
        duration_days: 3,
        quantity: 3,
      });
      expect(result.success).toBe(false);
    });

    it("rejects approved_dose_mg <= 0", () => {
      const result = prescriptionItemFinalSchema.safeParse({
        drug_id: VALID_DRUG_ID,
        approved_dose_mg: 0,
        frequency: "1×1",
        duration_days: 3,
        quantity: 3,
      });
      expect(result.success).toBe(false);
    });
  });

  describe("assertVet", () => {
    it("allows vet role", () => {
      expect(() => assertVet("vet")).not.toThrow();
    });

    it("allows admin role (ADR 0009)", () => {
      expect(() => assertVet("admin")).not.toThrow();
    });

    it("rejects paramedic", () => {
      expect(() => assertVet("paramedic")).toThrow(PrescriptionError);
    });

    it("rejects receptionist", () => {
      expect(() => assertVet("receptionist")).toThrow(PrescriptionError);
    });

    it("rejects owner", () => {
      expect(() => assertVet("owner")).toThrow(PrescriptionError);
    });
  });

  describe("assertVisitForPrescription", () => {
    const allowed = ["in_exam", "treatment", "awaiting_payment", "paid", "completed"];
    const disallowed = ["booked", "confirmed", "checked_in", "triaged", "cancelled", "no_show", "rescheduled"];

    allowed.forEach((status) => {
      it(`allows ${status}`, () => {
        expect(() => assertVisitForPrescription(status)).not.toThrow();
      });
    });

    disallowed.forEach((status) => {
      it(`rejects ${status}`, () => {
        expect(() => assertVisitForPrescription(status)).toThrow(PrescriptionError);
      });
    });
  });

  describe("assertPrescriptionTransition", () => {
    it.each([
      ["draft", "final"],
      ["draft", "cancelled"],
      ["final", "dispensed"],
      ["final", "cancelled"],
    ])("allows %s → %s", (from, to) => {
      expect(() => assertPrescriptionTransition(from, to)).not.toThrow();
    });

    it.each([
      ["final", "draft"],
      ["dispensed", "draft"],
      ["dispensed", "final"],
      ["cancelled", "draft"],
      ["draft", "dispensed"],
    ])("rejects %s → %s", (from, to) => {
      expect(() => assertPrescriptionTransition(from, to)).toThrow(PrescriptionError);
    });
  });

  describe("assertCanDispense", () => {
    it("allows vet", () => {
      expect(() => assertCanDispense("vet")).not.toThrow();
    });

    it("allows paramedic", () => {
      expect(() => assertCanDispense("paramedic")).not.toThrow();
    });

    it.each(["receptionist", "admin", "client"])("rejects %s", (role) => {
      expect(() => assertCanDispense(role)).toThrow(PrescriptionError);
    });
  });

  describe("assertPrescriptionDispensable", () => {
    it("allows final", () => {
      expect(() => assertPrescriptionDispensable("final")).not.toThrow();
    });

    it.each(["draft", "dispensed", "cancelled"])("rejects %s", (status) => {
      expect(() => assertPrescriptionDispensable(status)).toThrow(PrescriptionError);
    });
  });

  describe("findDrugAllergyConflicts", () => {
    const allergies = [
      { allergen: "Amoxicillin", active: true },
      { allergen: "Sulfa", active: true },
      { allergen: "Kacang", active: false },
    ];

    it("matches allergen against drug name", () => {
      expect(
        findDrugAllergyConflicts(allergies, { name: "Amoxicillin Trihydrate", generic: null }),
      ).toEqual(["Amoxicillin"]);
    });

    it("matches allergen against generic name", () => {
      expect(
        findDrugAllergyConflicts(allergies, { name: "Broadcillin", generic: "amoxicillin" }),
      ).toEqual(["Amoxicillin"]);
    });

    it("ignores inactive allergies", () => {
      expect(findDrugAllergyConflicts(allergies, { name: "Kacang Obat", generic: null })).toEqual([]);
    });

    it("returns empty when no conflict", () => {
      expect(
        findDrugAllergyConflicts(allergies, { name: "Paracetamol", generic: "acetaminophen" }),
      ).toEqual([]);
    });

    it("ignores allergens shorter than 3 characters", () => {
      expect(
        findDrugAllergyConflicts([{ allergen: "AB", active: true }], {
          name: "AB Obat",
          generic: null,
        }),
      ).toEqual([]);
    });
  });

  describe("assertPrescriptionNotEmpty", () => {
    it("allows non-empty items", () => {
      expect(() =>
        assertPrescriptionNotEmpty([
          {
            drug_id: VALID_DRUG_ID,
            approved_dose_mg: 100,
            frequency: "1×1",
            duration_days: 3,
            quantity: 3,
          },
        ]),
      ).not.toThrow();
    });

    it("rejects empty items", () => {
      expect(() => assertPrescriptionNotEmpty([])).toThrow(PrescriptionError);
    });
  });

  describe("assertAllItemsApproved", () => {
    it("allows items with approved_dose_mg", () => {
      expect(() =>
        assertAllItemsApproved([
          {
            drug_id: VALID_DRUG_ID,
            approved_dose_mg: 100,
            frequency: "1×1",
            duration_days: 3,
            quantity: 3,
          },
        ]),
      ).not.toThrow();
    });

    it("rejects items without approved_dose_mg", () => {
      expect(() =>
        assertAllItemsApproved([
          {
            drug_id: VALID_DRUG_ID,
            approved_dose_mg: undefined as unknown as number,
            frequency: "1×1",
            duration_days: 3,
            quantity: 3,
          },
        ]),
      ).toThrow(PrescriptionError);
    });

    it("rejects items with null approved_dose_mg", () => {
      expect(() =>
        assertAllItemsApproved([
          {
            drug_id: VALID_DRUG_ID,
            approved_dose_mg: null as unknown as number,
            frequency: "1×1",
            duration_days: 3,
            quantity: 3,
          },
        ]),
      ).toThrow(PrescriptionError);
    });
  });

  describe("calculateTotalQuantity", () => {
    it("sums quantities", () => {
      expect(
        calculateTotalQuantity([
          { drug_id: "1", approved_dose_mg: 100, frequency: "1×1", duration_days: 3, quantity: 3 },
          { drug_id: "2", approved_dose_mg: 200, frequency: "2×1", duration_days: 5, quantity: 10 },
        ]),
      ).toBe(13);
    });

    it("returns 0 for empty array", () => {
      expect(calculateTotalQuantity([])).toBe(0);
    });
  });

  describe("formatPrescriptionItem", () => {
    it("formats with ml when approved_dose_ml present", () => {
      const result = formatPrescriptionItem({
        drug_id: VALID_DRUG_ID,
        approved_dose_mg: 20.5,
        approved_dose_ml: 0.41,
        frequency: "2×1",
        duration_days: 5,
        quantity: 10,
        drug_name: "Amoxicillin Sirup",
        instructions: "Sesudah makan",
      });
      expect(result).toBe("Amoxicillin Sirup — 20.5 mg (0.41 ml) · 2×1 · 5 hari · 10 · Sesudah makan");
    });

    it("formats without ml when approved_dose_ml absent", () => {
      const result = formatPrescriptionItem({
        drug_id: VALID_DRUG_ID,
        approved_dose_mg: 500,
        frequency: "1×1",
        duration_days: 3,
        quantity: 3,
        drug_name: "Paracetamol Tablet",
      });
      expect(result).toBe("Paracetamol Tablet — 500 mg · 1×1 · 3 hari · 3");
    });

    it("marks item without approved dose as not approved", () => {
      const result = formatPrescriptionItem({
        drug_id: VALID_DRUG_ID,
        approved_dose_mg: null,
        frequency: "1×1",
        duration_days: 3,
        quantity: 3,
        drug_name: "Amoxicillin",
      });
      expect(result).toContain("dosis belum disetujui");
      expect(result).not.toContain("null mg");
    });

    it("shows suggestion when approved dose is missing but suggestion exists", () => {
      const result = formatPrescriptionItem({
        drug_id: VALID_DRUG_ID,
        calculated_dose_mg: 50,
        approved_dose_mg: null,
        frequency: "1×1",
        duration_days: 3,
        quantity: 3,
        drug_name: "Amoxicillin",
      });
      expect(result).toContain("saran 50 mg (belum disetujui)");
    });
  });
});