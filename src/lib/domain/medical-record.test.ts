import { describe, it, expect } from "vitest";
import {
  soapSchema,
  diagnosisSchema,
  treatmentSchema,
  assertVet,
  assertClinical,
  assertVisitForMedicalRecord,
  hasSevereAllergy,
  getSevereAllergens,
  findAllergyConflicts,
  assertCanSupersede,
  MedicalRecordError,
} from "./medical-record";

describe("medical-record domain", () => {
  describe("soapSchema", () => {
    it("accepts valid SOAP input", () => {
      const result = soapSchema.safeParse({
        subjective: "Muntah sejak pagi",
        objective: "Suhu 39.5, HR 140",
        assessment: "Gastroenteritis akut",
        plan: "Infus, antiemetik, follow-up 2 hari",
        follow_up_on: "2026-11-27",
      });
      expect(result.success).toBe(true);
      if (result.success) expect(result.data).toBeDefined();
    });

    it("accepts a single filled SOAP section", () => {
      const result = soapSchema.safeParse({
        subjective: "Muntah sejak pagi",
        objective: "",
        assessment: "",
        plan: "",
        follow_up_on: "",
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.subjective).toBe("Muntah sejak pagi");
        expect(result.data.objective).toBeNull();
      }
    });

    it("rejects empty SOAP", () => {
      const result = soapSchema.safeParse({
        subjective: "",
        objective: "",
        assessment: "",
        plan: "",
        follow_up_on: "",
      });
      expect(result.success).toBe(false);
    });

    it("rejects follow-up date without any SOAP section", () => {
      const result = soapSchema.safeParse({
        subjective: "",
        objective: "",
        assessment: "",
        plan: "",
        follow_up_on: "2026-11-27",
      });
      expect(result.success).toBe(false);
    });

    it("rejects follow_up_on invalid format", () => {
      const result = soapSchema.safeParse({
        subjective: "test",
        objective: "test",
        assessment: "test",
        plan: "test",
        follow_up_on: "27-11-2026",
      });
      expect(result.success).toBe(false);
    });

    it("enforces max length", () => {
      const long = "a".repeat(2001);
      const result = soapSchema.safeParse({
        subjective: long,
        objective: "test",
        assessment: "test",
        plan: "test",
        follow_up_on: "",
      });
      expect(result.success).toBe(false);
    });
  });

  describe("diagnosisSchema", () => {
    it("accepts valid diagnosis", () => {
      const result = diagnosisSchema.safeParse({
        code: "A09",
        name: "Gastroenteritis akut",
        is_primary: true,
        notes: "Kemungkinan viral",
      });
      expect(result.success).toBe(true);
      if (result.success) expect(result.data.is_primary).toBe(true);
    });

    it("requires name", () => {
      const result = diagnosisSchema.safeParse({
        code: "A09",
        name: "",
        is_primary: false,
        notes: "",
      });
      expect(result.success).toBe(false);
    });

    it("defaults is_primary to false", () => {
      const result = diagnosisSchema.safeParse({
        name: "Test",
      });
      expect(result.success).toBe(true);
      if (result.success) expect(result.data.is_primary).toBe(false);
    });
  });

  describe("treatmentSchema", () => {
    it("accepts valid treatment with ISO timestamp", () => {
      const result = treatmentSchema.safeParse({
        name: "Infus Ringer Laktat 500ml",
        notes: "IV drip 20 tetes/menit",
        performed_at: "2026-11-25T10:30:00.000Z",
      });
      expect(result.success).toBe(true);
    });

    it("rejects invalid timestamp format", () => {
      const result = treatmentSchema.safeParse({
        name: "Test",
        performed_at: "2026-11-25 10:30",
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
      expect(() => assertVet("paramedic")).toThrow(MedicalRecordError);
    });

    it("rejects receptionist", () => {
      expect(() => assertVet("receptionist")).toThrow(MedicalRecordError);
    });
  });

  describe("assertClinical", () => {
    it("allows vet", () => {
      expect(() => assertClinical("vet")).not.toThrow();
    });

    it("allows paramedic", () => {
      expect(() => assertClinical("paramedic")).not.toThrow();
    });

    it("allows admin (ADR 0009)", () => {
      expect(() => assertClinical("admin")).not.toThrow();
    });

    it("rejects receptionist", () => {
      expect(() => assertClinical("receptionist")).toThrow(MedicalRecordError);
    });
  });

  describe("assertVisitForMedicalRecord", () => {
    const allowed = ["triaged", "in_exam", "treatment", "awaiting_payment", "paid", "completed"];
    const disallowed = ["booked", "confirmed", "checked_in", "cancelled", "no_show", "rescheduled"];

    allowed.forEach((status) => {
      it(`allows ${status}`, () => {
        expect(() => assertVisitForMedicalRecord(status)).not.toThrow();
      });
    });

    disallowed.forEach((status) => {
      it(`rejects ${status}`, () => {
        expect(() => assertVisitForMedicalRecord(status)).toThrow(MedicalRecordError);
      });
    });
  });

  describe("allergy helpers", () => {
    const allergies = [
      { allergen: "Penicillin", severity: "berat", active: true },
      { allergen: "Sulfamethoxazole", severity: "sedang", active: true },
      { allergen: "Amoxicillin", severity: "ringan", active: false },
    ] as const;

    it("detects severe allergy", () => {
      expect(hasSevereAllergy(allergies)).toBe(true);
    });

    it("returns severe allergens", () => {
      expect(getSevereAllergens(allergies)).toEqual(["Penicillin"]);
    });

    it("ignores inactive severe allergy", () => {
      const inactive = [
        { allergen: "Penicillin", severity: "berat", active: false },
      ] as const;
      expect(hasSevereAllergy(inactive)).toBe(false);
      expect(getSevereAllergens(inactive)).toEqual([]);
    });

    it("finds active allergen mentioned in free text", () => {
      const conflicts = findAllergyConflicts(
        allergies,
        "Injeksi Amoxicillin 250mg dan Penicillin",
      );
      expect(conflicts).toEqual(["Penicillin"]);
    });

    it("ignores inactive allergen in free text", () => {
      expect(findAllergyConflicts(allergies, "Amoxicillin sirup")).toEqual([]);
    });

    it("returns empty list when no allergen matches", () => {
      expect(findAllergyConflicts(allergies, "Infus Ringer Laktat")).toEqual([]);
    });
  });

  describe("assertCanSupersede", () => {
    it("allows null supersedes_id", () => {
      expect(() => assertCanSupersede(null, null)).not.toThrow();
    });

    it("allows valid supersede target", () => {
      const existing = { id: "old-id", superseded_at: null };
      expect(() => assertCanSupersede("old-id", existing)).not.toThrow();
    });

    it("rejects missing target", () => {
      expect(() => assertCanSupersede("missing-id", null)).toThrow(MedicalRecordError);
    });

    it("rejects already superseded target", () => {
      const existing = { id: "old-id", superseded_at: "2026-11-25T10:00:00.000Z" };
      expect(() => assertCanSupersede("old-id", existing)).toThrow(MedicalRecordError);
    });
  });
});