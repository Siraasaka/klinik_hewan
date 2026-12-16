import { z } from "zod";

/**
 * Domain klien & hewan. Tanpa I/O.
 *
 * Pasien adalah hewan; satu klien bisa punya banyak hewan.
 * Semua validasi di sini dipakai server action, bukan hanya UI.
 */

export class PatientError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PatientError";
  }
}

export const PET_SPECIES = ["kucing", "anjing", "kelinci", "burung", "lainnya"] as const;
export type PetSpecies = (typeof PET_SPECIES)[number];

export const PET_SPECIES_LABEL: Record<PetSpecies, string> = {
  kucing: "Kucing",
  anjing: "Anjing",
  kelinci: "Kelinci",
  burung: "Burung",
  lainnya: "Lainnya",
};

export const PET_SEX = ["jantan", "betina", "tidak_diketahui"] as const;
export type PetSex = (typeof PET_SEX)[number];

export const PET_SEX_LABEL: Record<PetSex, string> = {
  jantan: "Jantan",
  betina: "Betina",
  tidak_diketahui: "Tidak diketahui",
};

export const ALLERGY_SEVERITY = ["ringan", "sedang", "berat"] as const;
export type AllergySeverity = (typeof ALLERGY_SEVERITY)[number];

export const ALLERGY_SEVERITY_LABEL: Record<AllergySeverity, string> = {
  ringan: "Ringan",
  sedang: "Sedang",
  berat: "Berat",
};

/**
 * Normalisasi nomor telepon Indonesia ke bentuk 62…
 * Menerima 0812…, +62 812…, 812…, dan spasi/tanda hubung.
 */
export function normalizePhone(input: string): string {
  const digits = input.replace(/\D/g, "");
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("8")) return `62${digits}`;
  return digits;
}

/** Nomor WA Indonesia yang masuk akal: 62 8 + 7–11 digit. */
export function isValidPhone(input: string): boolean {
  return /^628\d{7,11}$/.test(normalizePhone(input));
}

const personName = z
  .string()
  .trim()
  .min(2, "Nama minimal 2 karakter")
  .max(120, "Nama maksimal 120 karakter");

export const petNameSchema = personName;

/**
 * "Moza, Mocha, Mochi" → tiga nama hewan.
 * Pemisah koma/titik koma/baris baru; duplikat (tanpa beda huruf besar) dibuang.
 */
export function parsePetNames(input: string): string[] {
  const seen = new Set<string>();
  return input
    .split(/[,;\n]/)
    .map((name) => name.trim())
    .filter((name) => {
      if (name === "") return false;
      const key = name.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

const phoneSchema = z
  .string()
  .trim()
  .min(1, "Nomor telepon wajib diisi")
  .transform(normalizePhone)
  .refine(isValidPhone, "Nomor telepon tidak valid. Contoh: 0812 3456 7890");

function optionalText(max: number) {
  return z
    .string()
    .trim()
    .max(max, `Maksimal ${max} karakter`)
    .transform((value) => (value === "" ? null : value));
}

function optionalDate(message: string, notFuture = false) {
  return z
    .string()
    .trim()
    .transform((value) => (value === "" ? null : value))
    .refine((value) => value === null || /^\d{4}-\d{2}-\d{2}$/.test(value), message)
    .refine(
      (value) => !notFuture || value === null || value <= new Date().toISOString().slice(0, 10),
      "Tanggal tidak boleh di masa depan",
    );
}

export const emailSchema = z
  .string()
  .trim()
  .min(1, "Email wajib diisi")
  .max(160, "Email maksimal 160 karakter")
  .refine(
    (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
    "Format email tidak valid",
  );

export const ownerSchema = z.object({
  full_name: personName,
  phone: phoneSchema,
  email: emailSchema,
  address: optionalText(300),
  notes: optionalText(500),
});

export type OwnerInput = z.output<typeof ownerSchema>;

const weightSchema = z
  .string()
  .trim()
  .transform((value) => (value === "" ? null : Number(value.replace(",", "."))))
  .refine(
    (value) => value === null || (Number.isFinite(value) && value > 0 && value <= 200),
    "Berat harus antara 0,01 dan 200 kg",
  );

export const petSchema = z.object({
  name: personName,
  species: z.enum(PET_SPECIES, { message: "Spesies tidak valid" }),
  breed: optionalText(80),
  sex: z.enum(PET_SEX, { message: "Jenis kelamin tidak valid" }),
  birth_date: optionalDate("Tanggal lahir tidak valid", true),
  weight_kg: weightSchema,
  color: optionalText(60),
  microchip: optionalText(60),
  notes: optionalText(500),
});

export type PetInput = z.output<typeof petSchema>;

export const allergySchema = z.object({
  allergen: z
    .string()
    .trim()
    .min(2, "Nama alergen minimal 2 karakter")
    .max(120, "Nama alergen maksimal 120 karakter"),
  reaction: optionalText(200),
  severity: z.enum(ALLERGY_SEVERITY, { message: "Tingkat alergi tidak valid" }),
});

export type AllergyInput = z.output<typeof allergySchema>;

export const conditionSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama kondisi minimal 2 karakter")
    .max(120, "Nama kondisi maksimal 120 karakter"),
  diagnosed_on: optionalDate("Tanggal diagnosis tidak valid", true),
  notes: optionalText(300),
});

export type ConditionInput = z.output<typeof conditionSchema>;

export const idSchema = z.uuid("ID tidak valid");

/**
 * Pertahanan lapis kedua: hewan harus benar-benar milik klien pada URL.
 * RLS tidak bisa memeriksa pasangan (pet_id, client_id) dari form.
 */
export function assertPetBelongsToOwner(petOwnerId: string, ownerId: string): void {
  if (petOwnerId !== ownerId) {
    throw new PatientError("Hewan ini bukan milik klien yang dituju.");
  }
}

/** Label umur ringkas dari tanggal lahir (YYYY-MM-DD). */
export function petAgeLabel(birthDate: string | null, now = new Date()): string | null {
  if (!birthDate) return null;
  const born = new Date(`${birthDate}T00:00:00Z`);
  if (Number.isNaN(born.getTime())) return null;

  let months =
    (now.getUTCFullYear() - born.getUTCFullYear()) * 12 +
    (now.getUTCMonth() - born.getUTCMonth());
  if (now.getUTCDate() < born.getUTCDate()) months -= 1;
  if (months < 0) return null;

  const years = Math.floor(months / 12);
  const rest = months % 12;
  if (years === 0) return `${rest} bl`;
  return rest === 0 ? `${years} th` : `${years} th ${rest} bl`;
}
