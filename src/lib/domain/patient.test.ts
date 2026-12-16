import { describe, expect, it } from "vitest";
import {
  allergySchema,
  assertPetBelongsToOwner,
  isValidPhone,
  normalizePhone,
  ownerSchema,
  parsePetNames,
  PatientError,
  petAgeLabel,
  petNameSchema,
  petSchema,
} from "./patient";

describe("nomor telepon", () => {
  it("menormalkan format Indonesia yang umum", () => {
    expect(normalizePhone("0812-3456-7890")).toBe("6281234567890");
    expect(normalizePhone("+62 812 3456 7890")).toBe("6281234567890");
    expect(normalizePhone("812 3456 7890")).toBe("6281234567890");
  });

  it("menerima nomor yang sah dan menolak yang tidak", () => {
    expect(isValidPhone("0812 3456 7890")).toBe(true);
    expect(isValidPhone("12345")).toBe(false);
    expect(isValidPhone("abcdefgh")).toBe(false);
    expect(isValidPhone("62812")).toBe(false);
  });
});

describe("validasi klien", () => {
  it("menyimpan nomor dalam bentuk 62", () => {
    const parsed = ownerSchema.parse({
      full_name: "Budi Santoso",
      phone: "0812 3456 7890",
      email: "budi@email.com",
      address: "",
      notes: "",
    });
    expect(parsed.phone).toBe("6281234567890");
    expect(parsed.email).toBe("budi@email.com");
  });

  it("email kosong menjadi null, email tidak valid ditolak", () => {
    const parsed = ownerSchema.parse({
      full_name: "Budi Santoso",
      phone: "08123456789",
      email: "",
      address: "",
      notes: "",
    });
    expect(parsed.email).toBeNull();

    const result = ownerSchema.safeParse({
      full_name: "Budi Santoso",
      phone: "08123456789",
      email: "bukan-email",
      address: "",
      notes: "",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.flatten().fieldErrors.email?.[0]).toMatch(/tidak valid/i);
    }
  });

  it("nama satu kata lolos tanpa gelar", () => {
    const parsed = ownerSchema.parse({
      full_name: "Ikhwan",
      phone: "08123456789",
      email: "",
      address: "",
      notes: "",
    });
    expect(parsed.full_name).toBe("Ikhwan");
  });

  it("menolak nama kosong", () => {
    const result = ownerSchema.safeParse({
      full_name: "   ",
      phone: "08123456789",
      email: "siti@email.com",
      address: "",
      notes: "",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.flatten().fieldErrors.full_name).toContain(
        "Nama minimal 2 karakter",
      );
    }
  });

  it("menolak telepon tidak valid dan email salah", () => {
    const result = ownerSchema.safeParse({
      full_name: "Siti",
      phone: "12345",
      email: "bukan-email",
      address: "",
      notes: "",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const errors = result.error.flatten().fieldErrors;
      expect(errors.phone?.[0]).toMatch(/tidak valid/i);
      expect(errors.email?.[0]).toMatch(/email/i);
    }
  });
});

describe("validasi hewan", () => {
  const base = {
    name: "Milo",
    species: "kucing",
    breed: "",
    sex: "jantan",
    birth_date: "2022-03-15",
    weight_kg: "4.2",
    color: "",
    microchip: "",
    notes: "",
  };

  it("menerima data hewan yang lengkap", () => {
    const parsed = petSchema.parse(base);
    expect(parsed.weight_kg).toBe(4.2);
    expect(parsed.breed).toBeNull();
  });

  it("menolak spesies dan berat yang tidak masuk akal", () => {
    const result = petSchema.safeParse({ ...base, species: "dragon", weight_kg: "250" });
    expect(result.success).toBe(false);
    if (!result.success) {
      const errors = result.error.flatten().fieldErrors;
      expect(errors.species?.[0]).toMatch(/spesies/i);
      expect(errors.weight_kg?.[0]).toMatch(/berat/i);
    }
  });

  it("menolak tanggal lahir di masa depan", () => {
    const result = petSchema.safeParse({ ...base, birth_date: "2999-01-01" });
    expect(result.success).toBe(false);
  });

  it("menolak hewan milik klien lain", () => {
    expect(() => assertPetBelongsToOwner("owner-a", "owner-a")).not.toThrow();
    expect(() => assertPetBelongsToOwner("owner-a", "owner-b")).toThrow(PatientError);
  });

  it("menghitung label umur", () => {
    const now = new Date("2026-11-21T00:00:00Z");
    expect(petAgeLabel("2022-03-15", now)).toBe("4 th 8 bl");
    expect(petAgeLabel("2026-06-01", now)).toBe("5 bl");
    expect(petAgeLabel(null, now)).toBeNull();
  });
});

describe("validasi alergi", () => {
  it("menolak alergen kosong dan tingkat yang tidak dikenal", () => {
    const result = allergySchema.safeParse({
      allergen: " ",
      reaction: "",
      severity: "kritis",
    });
    expect(result.success).toBe(false);
  });
});

describe("nama hewan dari satu kolom", () => {
  it("memecah koma dan membuang spasi serta duplikat", () => {
    expect(parsePetNames(" Moza, Mocha ,, mochi \n MOCHA ; ")).toEqual([
      "Moza",
      "Mocha",
      "mochi",
    ]);
  });

  it("kosong menghasilkan daftar kosong", () => {
    expect(parsePetNames("   ")).toEqual([]);
  });

  it("menolak nama yang terlalu pendek", () => {
    expect(petNameSchema.safeParse("M").success).toBe(false);
    expect(petNameSchema.safeParse("Moza").success).toBe(true);
  });
});
