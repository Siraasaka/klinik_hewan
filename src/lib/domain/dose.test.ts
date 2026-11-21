import { describe, expect, it } from "vitest";
import { calculateDose, DoseInputError, formatDose } from "./dose";

describe("calculateDose", () => {
  it("menghitung mg dan ml dari berat badan", () => {
    const result = calculateDose({
      weightKg: 4.1,
      mgPerKg: 5,
      concentrationMgPerMl: 50,
    });
    expect(result.mg).toBe(20.5);
    expect(result.ml).toBe(0.41);
    expect(result.cappedByMax).toBe(false);
  });

  it("mengembalikan ml null bila konsentrasi tidak diketahui", () => {
    const result = calculateDose({ weightKg: 18, mgPerKg: 10 });
    expect(result.mg).toBe(180);
    expect(result.ml).toBeNull();
  });

  it("memotong dosis pada batas maksimum sekali pemberian", () => {
    const result = calculateDose({
      weightKg: 40,
      mgPerKg: 10,
      maxSingleDoseMg: 250,
    });
    expect(result.mg).toBe(250);
    expect(result.cappedByMax).toBe(true);
  });

  it("menolak berat badan di luar rentang wajar", () => {
    expect(() => calculateDose({ weightKg: 0, mgPerKg: 5 })).toThrow(DoseInputError);
    expect(() => calculateDose({ weightKg: 500, mgPerKg: 5 })).toThrow(DoseInputError);
    expect(() => calculateDose({ weightKg: Number.NaN, mgPerKg: 5 })).toThrow(
      DoseInputError,
    );
  });

  it("menolak dosis atau konsentrasi tidak valid", () => {
    expect(() => calculateDose({ weightKg: 5, mgPerKg: 0 })).toThrow(DoseInputError);
    expect(() =>
      calculateDose({ weightKg: 5, mgPerKg: 5, concentrationMgPerMl: -1 }),
    ).toThrow(DoseInputError);
  });

  it("memformat hasil untuk ditampilkan", () => {
    expect(formatDose({ mg: 20.5, ml: 0.41, cappedByMax: false })).toBe(
      "20.5 mg (0.41 ml)",
    );
    expect(formatDose({ mg: 180, ml: null, cappedByMax: false })).toBe("180 mg");
  });
});
