import { getSupabaseServerClient } from "@/lib/supabase/server";
import { normalizePhone } from "@/lib/domain/patient";
import type {
  AllergyInput,
  ConditionInput,
  OwnerInput,
  PetInput,
} from "@/lib/domain/patient";

/**
 * Satu-satunya lapisan akses database untuk pemilik & hewan.
 * Semua query memakai cookie sesi sehingga RLS ikut berlaku.
 */

export type PatientDirectoryRow = {
  pet_id: string;
  owner_id: string;
  pet_name: string;
  species: string;
  breed: string | null;
  sex: string;
  birth_date: string | null;
  weight_kg: number | string | null;
  archived_at: string | null;
  owner_name: string;
  owner_phone: string;
  allergy_count: number;
  condition_count: number;
  has_severe_allergy: boolean;
};

export type OwnerDetail = {
  id: string;
  full_name: string;
  phone: string;
  email: string | null;
  address: string | null;
  notes: string | null;
  created_at: string;
};

export type PetRecord = {
  id: string;
  owner_id: string;
  name: string;
  species: string;
  breed: string | null;
  sex: string;
  birth_date: string | null;
  weight_kg: number | string | null;
  color: string | null;
  microchip: string | null;
  notes: string | null;
  archived_at: string | null;
};

export type PetAllergy = {
  id: string;
  pet_id: string;
  allergen: string;
  reaction: string | null;
  severity: string;
  active: boolean;
};

export type PetCondition = {
  id: string;
  pet_id: string;
  name: string;
  diagnosed_on: string | null;
  notes: string | null;
  active: boolean;
};

export type PetWithWarnings = PetRecord & {
  allergies: PetAllergy[];
  conditions: PetCondition[];
};

export type OwnerWithPets = {
  owner: OwnerDetail;
  pets: PetWithWarnings[];
};

const DIRECTORY_COLUMNS =
  "pet_id, owner_id, pet_name, species, breed, sex, birth_date, weight_kg, " +
  "archived_at, owner_name, owner_phone, allergy_count, condition_count, has_severe_allergy";

/** Buang karakter yang merusak sintaks filter PostgREST. */
function sanitizeSearch(input: string): string {
  return input
    .trim()
    .slice(0, 60)
    .replace(/[,()%\\]/g, " ")
    .trim();
}

export async function searchPatients(query: string): Promise<PatientDirectoryRow[]> {
  const supabase = await getSupabaseServerClient();
  const q = sanitizeSearch(query);

  let request = supabase
    .from("v_patient_directory")
    .select(DIRECTORY_COLUMNS)
    .is("archived_at", null)
    .order("pet_name")
    .limit(100);

  if (q) {
    const filters = [`pet_name.ilike.%${q}%`, `owner_name.ilike.%${q}%`];
    const digits = normalizePhone(q);
    if (digits.length >= 4) filters.push(`owner_phone.ilike.%${digits}%`);
    request = request.or(filters.join(","));
  }

  const { data, error } = await request;
  if (error) throw new Error(`Gagal mencari pasien: ${error.message}`);
  return (data ?? []) as unknown as PatientDirectoryRow[];
}

export async function getOwnerDetail(ownerId: string): Promise<OwnerDetail | null> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("owners")
    .select("id, full_name, phone, email, address, notes, created_at")
    .eq("id", ownerId)
    .maybeSingle();

  if (error) throw new Error(`Gagal memuat pemilik: ${error.message}`);
  return (data as OwnerDetail | null) ?? null;
}

export async function getOwnerWithPets(ownerId: string): Promise<OwnerWithPets | null> {
  const owner = await getOwnerDetail(ownerId);
  if (!owner) return null;

  const supabase = await getSupabaseServerClient();
  const { data: pets, error: petsError } = await supabase
    .from("pets")
    .select(
      "id, owner_id, name, species, breed, sex, birth_date, weight_kg, color, " +
        "microchip, notes, archived_at",
    )
    .eq("owner_id", ownerId)
    .is("archived_at", null)
    .order("name");

  if (petsError) throw new Error(`Gagal memuat hewan: ${petsError.message}`);

  const petRows = (pets ?? []) as unknown as PetRecord[];
  if (petRows.length === 0) return { owner, pets: [] };

  const petIds = petRows.map((pet) => pet.id);
  const [{ data: allergies, error: allergyError }, { data: conditions, error: conditionError }] =
    await Promise.all([
      supabase
        .from("pet_allergies")
        .select("id, pet_id, allergen, reaction, severity, active")
        .in("pet_id", petIds)
        .eq("active", true)
        .order("severity"),
      supabase
        .from("pet_conditions")
        .select("id, pet_id, name, diagnosed_on, notes, active")
        .in("pet_id", petIds)
        .eq("active", true)
        .order("name"),
    ]);

  if (allergyError) throw new Error(`Gagal memuat alergi: ${allergyError.message}`);
  if (conditionError) throw new Error(`Gagal memuat kondisi: ${conditionError.message}`);

  const allergyRows = (allergies ?? []) as PetAllergy[];
  const conditionRows = (conditions ?? []) as PetCondition[];

  return {
    owner,
    pets: petRows.map((pet) => ({
      ...pet,
      allergies: allergyRows.filter((row) => row.pet_id === pet.id),
      conditions: conditionRows.filter((row) => row.pet_id === pet.id),
    })),
  };
}

export async function getPetById(petId: string): Promise<PetRecord | null> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("pets")
    .select(
      "id, owner_id, name, species, breed, sex, birth_date, weight_kg, color, " +
        "microchip, notes, archived_at",
    )
    .eq("id", petId)
    .maybeSingle();

  if (error) throw new Error(`Gagal memuat hewan: ${error.message}`);
  return (data as PetRecord | null) ?? null;
}

export async function insertOwner(input: OwnerInput): Promise<string> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("owners")
    .insert(input)
    .select("id")
    .single();

  if (error) throw error;
  return (data as { id: string }).id;
}

export async function insertPet(ownerId: string, input: PetInput): Promise<string> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("pets")
    .insert({ ...input, owner_id: ownerId })
    .select("id")
    .single();

  if (error) throw error;
  return (data as { id: string }).id;
}

export async function updatePet(petId: string, input: PetInput): Promise<void> {
  const supabase = await getSupabaseServerClient();
  const { error } = await supabase.from("pets").update(input).eq("id", petId);
  if (error) throw error;
}

export async function insertAllergy(
  petId: string,
  staffId: string,
  input: AllergyInput,
): Promise<void> {
  const supabase = await getSupabaseServerClient();
  const { error } = await supabase
    .from("pet_allergies")
    .insert({ ...input, pet_id: petId, recorded_by: staffId });
  if (error) throw error;
}

export async function insertCondition(
  petId: string,
  staffId: string,
  input: ConditionInput,
): Promise<void> {
  const supabase = await getSupabaseServerClient();
  const { error } = await supabase
    .from("pet_conditions")
    .insert({ ...input, pet_id: petId, recorded_by: staffId });
  if (error) throw error;
}

/** Pemilik + hewan untuk dropdown check-in. */
export type OwnerPetOption = {
  owner_id: string;
  pet_id: string;
  pet_name: string;
  species: string;
  owner_name: string;
};

export async function listOwnerPetOptions(): Promise<OwnerPetOption[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_patient_directory")
    .select("pet_id, owner_id, pet_name, species, owner_name")
    .is("archived_at", null)
    .order("owner_name")
    .order("pet_name");

  if (error) throw new Error(`Gagal memuat daftar pemilik & hewan: ${error.message}`);
  return (data ?? []) as unknown as OwnerPetOption[];
}

/** Cari pemilik berdasarkan nomor telepon (sudah dinormalisasi 62…). */
export async function findOwnerByPhone(phone: string): Promise<OwnerDetail | null> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("owners")
    .select("id, full_name, phone, email, address, notes, created_at")
    .eq("phone", phone)
    .maybeSingle();

  if (error) throw new Error(`Gagal mencari pemilik: ${error.message}`);
  return (data as OwnerDetail | null) ?? null;
}

/** Buat pemilik baru (resepsionis boleh menambah). */
export async function insertOwnerMinimal(input: {
  full_name: string;
  phone: string;
  email: string | null;
}): Promise<string> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("owners")
    .insert(input)
    .select("id")
    .single();

  if (error) throw error;
  return (data as { id: string }).id;
}

/** Cari hewan milik satu pemilik berdasarkan nama (case-insensitive). */
export async function findPetByOwnerAndName(
  ownerId: string,
  name: string,
): Promise<PetRecord | null> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("pets")
    .select(
      "id, owner_id, name, species, breed, sex, birth_date, weight_kg, color, " +
        "microchip, notes, archived_at",
    )
    .eq("owner_id", ownerId)
    .ilike("name", name)
    .is("archived_at", null)
    .order("name")
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(`Gagal mencari hewan: ${error.message}`);
  return (data as PetRecord | null) ?? null;
}

/** Buat hewan baru untuk pemilik yang sudah ada. */
export async function insertPetMinimal(
  ownerId: string,
  input: { name: string; species: string; breed: string | null; sex: string },
): Promise<string> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("pets")
    .insert({ ...input, owner_id: ownerId })
    .select("id")
    .single();

  if (error) throw error;
  return (data as { id: string }).id;
}
