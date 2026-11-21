/**
 * Kalkulator dosis.
 *
 * ATURAN MEDIS: hasil fungsi ini adalah **saran**, bukan keputusan.
 * UI wajib meminta dokter menyetujui dosis sebelum masuk ke resep.
 * Nilai yang disimpan ke rekam medis adalah `approvedDose`, bukan `suggested`.
 */

export const MAX_SANE_WEIGHT_KG = 200;
export const MIN_SANE_WEIGHT_KG = 0.1;

export type DoseInput = {
  /** Berat badan pasien dalam kg. */
  weightKg: number;
  /** Dosis dalam mg per kg berat badan. */
  mgPerKg: number;
  /** Konsentrasi sediaan (mg/ml). Bila kosong, hasil ml = null. */
  concentrationMgPerMl?: number;
  /** Batas maksimum dosis sekali pemberian (mg). */
  maxSingleDoseMg?: number;
};

export type DoseResult = {
  /** Total dosis dalam mg, dibulatkan 2 desimal. */
  mg: number;
  /** Volume dalam ml bila konsentrasi diketahui. */
  ml: number | null;
  /** True bila dosis dipotong oleh maxSingleDoseMg. */
  cappedByMax: boolean;
};

export class DoseInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DoseInputError";
  }
}

export function calculateDose(input: DoseInput): DoseResult {
  const { weightKg, mgPerKg, concentrationMgPerMl, maxSingleDoseMg } = input;

  if (!Number.isFinite(weightKg)) throw new DoseInputError("Berat badan tidak valid");
  if (weightKg < MIN_SANE_WEIGHT_KG || weightKg > MAX_SANE_WEIGHT_KG) {
    throw new DoseInputError(
      `Berat badan di luar rentang wajar (${MIN_SANE_WEIGHT_KG}–${MAX_SANE_WEIGHT_KG} kg)`,
    );
  }
  if (!Number.isFinite(mgPerKg) || mgPerKg <= 0) {
    throw new DoseInputError("Dosis mg/kg harus lebih dari 0");
  }
  if (concentrationMgPerMl !== undefined && concentrationMgPerMl <= 0) {
    throw new DoseInputError("Konsentrasi harus lebih dari 0");
  }

  const rawMg = weightKg * mgPerKg;
  const cappedByMax = maxSingleDoseMg !== undefined && rawMg > maxSingleDoseMg;
  const mg = round2(cappedByMax ? maxSingleDoseMg! : rawMg);

  return {
    mg,
    ml: concentrationMgPerMl ? round2(mg / concentrationMgPerMl) : null,
    cappedByMax,
  };
}

export function formatDose(result: DoseResult): string {
  if (result.ml === null) return `${result.mg} mg`;
  return `${result.mg} mg (${result.ml} ml)`;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}
