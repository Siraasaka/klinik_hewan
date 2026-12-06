import { getSupabaseServerClient } from "@/lib/supabase/server";
import { recordPetWeight } from "@/lib/db/pet-weights";
import { normalizePhone, PatientError } from "@/lib/domain/patient";
import type {
  AllergyInput,
  ConditionInput,
  OwnerInput,
  PetInput,
} from "@/lib/domain/patient";

/**
 * Satu-satunya lapisan akses database untuk klien & hewan.
 * Semua query memakai cookie sesi sehingga RLS ikut berlaku.
 */

export type PatientDirectoryRow = {
  pet_id: string;
  client_id: string;
  pet_name: string;
  species: string;
  breed: string | null;
  sex: string;
  birth_date: string | null;
  weight_kg: number | string | null;
  archived_at: string | null;
  client_name: string;
  client_phone: string;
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
  photo_path: string | null;
  created_at: string;
};

export type PetRecord = {
  id: string;
  client_id: string;
  name: string;
  species: string;
  breed: string | null;
  sex: string;
  birth_date: string | null;
  weight_kg: number | string | null;
  color: string | null;
  microchip: string | null;
  notes: string | null;
  photo_path: string | null;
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

export type OwnerListRow = OwnerDetail & { pet_count: number };

export type PetAdminRow = PetRecord & {
  client_name: string;
  client_phone: string;
};

const DIRECTORY_COLUMNS =
  "pet_id, client_id, pet_name, species, breed, sex, birth_date, weight_kg, " +
  "archived_at, client_name, client_phone, allergy_count, condition_count, has_severe_allergy";

/** Buang karakter yang merusak sintaks filter PostgREST. */
export function sanitizeSearch(input: string): string {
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
    const filters = [`pet_name.ilike.%${q}%`, `client_name.ilike.%${q}%`];
    const digits = normalizePhone(q);
    if (digits.length >= 4) filters.push(`client_phone.ilike.%${digits}%`);
    request = request.or(filters.join(","));
  }

  const { data, error } = await request;
  if (error) throw new Error(`Gagal mencari pasien: ${error.message}`);
  return (data ?? []) as unknown as PatientDirectoryRow[];
}

export async function getOwnerDetail(ownerId: string): Promise<OwnerDetail | null> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("clients")
    .select("id, full_name, phone, email, address, notes, photo_path, created_at")
    .eq("id", ownerId)
    .is("archived_at", null)
    .maybeSingle();

  if (error) throw new Error(`Gagal memuat klien: ${error.message}`);
  return (data as OwnerDetail | null) ?? null;
}

/** Akun login yang tertaut ke klien, atau null bila belum ada. */
export async function getOwnerPortalUserId(ownerId: string): Promise<string | null> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("client_users")
    .select("user_id")
    .eq("client_id", ownerId)
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(`Gagal memuat akses portal: ${error.message}`);
  return (data as { user_id: string } | null)?.user_id ?? null;
}

// Pesan dari RPC sudah berbahasa Indonesia dan aman ditampilkan.
const PORTAL_LINK_CODES = new Set(["P0002", "23505", "22023", "42501"]);

export async function linkOwnerPortal(ownerId: string, email: string): Promise<void> {
  const supabase = await getSupabaseServerClient();
  const { error } = await supabase.rpc("link_client_portal", {
    p_client_id: ownerId,
    p_email: email,
  });

  if (!error) return;
  if (error.code && PORTAL_LINK_CODES.has(error.code)) {
    throw new PatientError(error.message);
  }
  throw new Error(`Gagal menautkan akun portal: ${error.message}`);
}

/** Daftar klien aktif atau arsip, termasuk yang belum punya hewan. */
export async function listOwners(query: string, archived = false): Promise<OwnerListRow[]> {
  const supabase = await getSupabaseServerClient();
  const q = sanitizeSearch(query);

  let request = supabase
    .from("clients")
    .select("id, full_name, phone, email, address, notes, photo_path, created_at")
    .order("full_name")
    .limit(200);
  request = archived
    ? request.not("archived_at", "is", null)
    : request.is("archived_at", null);

  if (q) {
    const filters = [`full_name.ilike.%${q}%`];
    const digits = normalizePhone(q);
    if (digits.length >= 4) filters.push(`phone.ilike.%${digits}%`);
    request = request.or(filters.join(","));
  }

  const { data, error } = await request;
  if (error) throw new Error(`Gagal memuat klien: ${error.message}`);

  const owners = (data ?? []) as unknown as OwnerDetail[];
  if (owners.length === 0) return [];

  let petRequest = supabase
    .from("pets")
    .select("client_id")
    .in(
      "client_id",
      owners.map((owner) => owner.id),
    );
  petRequest = archived
    ? petRequest.not("archived_at", "is", null)
    : petRequest.is("archived_at", null);

  const { data: pets, error: petError } = await petRequest;

  if (petError) throw new Error(`Gagal menghitung hewan: ${petError.message}`);

  const counts = new Map<string, number>();
  for (const pet of (pets ?? []) as Array<{ client_id: string }>) {
    counts.set(pet.client_id, (counts.get(pet.client_id) ?? 0) + 1);
  }

  return owners.map((owner) => ({
    ...owner,
    pet_count: counts.get(owner.id) ?? 0,
  }));
}

/** Daftar hewan aktif dengan data klien, dipakai halaman CRUD hewan. */
export async function listPetsForAdmin(query: string): Promise<PetAdminRow[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("pets")
    .select(
      "id, client_id, name, species, breed, sex, birth_date, weight_kg, color, " +
        "microchip, notes, photo_path, archived_at, clients!inner(full_name, phone)",
    )
    .is("archived_at", null)
    .order("name")
    .limit(200);

  if (error) throw new Error(`Gagal memuat hewan: ${error.message}`);

  const rows = (data ?? []) as unknown as Array<
    PetRecord & {
      clients:
        | { full_name: string; phone: string }
        | { full_name: string; phone: string }[]
        | null;
    }
  >;

  const needle = query.trim().toLowerCase();
  const digits = normalizePhone(query);

  return rows
    .map(({ clients, ...pet }) => {
      const owner = Array.isArray(clients) ? clients[0] : clients;
      return {
        ...pet,
        client_name: owner?.full_name ?? "",
        client_phone: owner?.phone ?? "",
      };
    })
    .filter(
      (pet) =>
        !needle ||
        pet.name.toLowerCase().includes(needle) ||
        pet.client_name.toLowerCase().includes(needle) ||
        (digits.length >= 4 && pet.client_phone.includes(digits)),
    );
}

export async function getOwnerWithPets(ownerId: string): Promise<OwnerWithPets | null> {
  const supabase = await getSupabaseServerClient();
  // Klien dan hewan (beserta alergi/kondisi) dimuat paralel: dulu tiga
  // roundtrip berurutan ke PostgREST, dipakai portal, booking, dan detail pasien.
  const [owner, petsResult] = await Promise.all([
    getOwnerDetail(ownerId),
    supabase
      .from("pets")
      .select(
        "id, client_id, name, species, breed, sex, birth_date, weight_kg, color, " +
          "microchip, notes, photo_path, archived_at, " +
          "pet_allergies(id, pet_id, allergen, reaction, severity, active), " +
          "pet_conditions(id, pet_id, name, diagnosed_on, notes, active)",
      )
      .eq("client_id", ownerId)
      .is("archived_at", null)
      .order("name"),
  ]);
  if (!owner) return null;

  if (petsResult.error) {
    throw new Error(`Gagal memuat hewan: ${petsResult.error.message}`);
  }

  type PetRow = PetRecord & {
    pet_allergies: PetAllergy[] | null;
    pet_conditions: PetCondition[] | null;
  };

  const petRows = (petsResult.data ?? []) as unknown as PetRow[];
  return {
    owner,
    pets: petRows.map(({ pet_allergies, pet_conditions, ...pet }) => ({
      ...pet,
      allergies: (pet_allergies ?? [])
        .filter((row) => row.active)
        .sort((a, b) => a.severity.localeCompare(b.severity)),
      conditions: (pet_conditions ?? [])
        .filter((row) => row.active)
        .sort((a, b) => a.name.localeCompare(b.name)),
    })),
  };
}

export async function getPetById(petId: string): Promise<PetRecord | null> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("pets")
    .select(
      "id, client_id, name, species, breed, sex, birth_date, weight_kg, color, " +
        "microchip, notes, photo_path, archived_at",
    )
    .eq("id", petId)
    .maybeSingle();

  if (error) throw new Error(`Gagal memuat hewan: ${error.message}`);
  return (data as PetRecord | null) ?? null;
}

export async function insertOwner(input: OwnerInput): Promise<string> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("clients")
    .insert(input)
    .select("id")
    .single();

  if (error) throw error;
  return (data as { id: string }).id;
}

export async function insertPet(
  ownerId: string,
  input: PetInput,
  recordedBy: string | null = null,
): Promise<string> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("pets")
    .insert({ ...input, client_id: ownerId })
    .select("id")
    .single();

  if (error) throw error;
  const petId = (data as { id: string }).id;
  if (input.weight_kg !== null) {
    await recordPetWeight(petId, input.weight_kg, recordedBy);
  }
  return petId;
}

export async function updatePet(
  petId: string,
  input: PetInput,
  recordedBy: string | null = null,
): Promise<void> {
  const supabase = await getSupabaseServerClient();
  const { error } = await supabase.from("pets").update(input).eq("id", petId);
  if (error) throw error;
  if (input.weight_kg !== null) {
    await recordPetWeight(petId, input.weight_kg, recordedBy);
  }
}

export async function updateOwnerPhoto(ownerId: string, photoPath: string | null): Promise<void> {
  const supabase = await getSupabaseServerClient();
  const { error } = await supabase
    .from("clients")
    .update({ photo_path: photoPath })
    .eq("id", ownerId);
  if (error) throw error;
}

export async function updatePetPhoto(petId: string, photoPath: string | null): Promise<void> {
  const supabase = await getSupabaseServerClient();
  const { error } = await supabase
    .from("pets")
    .update({ photo_path: photoPath })
    .eq("id", petId);
  if (error) throw error;
}

/** URL foto privat berumur pendek; null bila belum ada foto atau gagal. */
export async function getProfilePhotoUrl(photoPath: string | null): Promise<string | null> {
  if (!photoPath) return null;
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase.storage
    .from("profile-photos")
    .createSignedUrl(photoPath, 300);
  if (error) {
    console.error("[profile-photo.url]", error.message);
    return null;
  }
  return data?.signedUrl ?? null;
}

export async function updateOwner(ownerId: string, input: OwnerInput): Promise<void> {
  const supabase = await getSupabaseServerClient();
  const { error } = await supabase.from("clients").update(input).eq("id", ownerId);
  if (error) throw error;
}

/** Arsipkan klien beserta semua hewannya (soft delete). */
export async function archiveOwner(ownerId: string): Promise<void> {
  const supabase = await getSupabaseServerClient();
  const archivedAt = new Date().toISOString();

  const { error: petsError } = await supabase
    .from("pets")
    .update({ archived_at: archivedAt })
    .eq("client_id", ownerId)
    .is("archived_at", null);
  if (petsError) throw petsError;

  const { error } = await supabase
    .from("clients")
    .update({ archived_at: archivedAt })
    .eq("id", ownerId);
  if (error) throw error;
}

/** Pulihkan klien arsip beserta hewan yang diarsipkan pada saat yang sama. */
export async function restoreOwner(ownerId: string): Promise<OwnerDetail> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("clients")
    .select("id, full_name, phone, email, address, notes, photo_path, created_at, archived_at")
    .eq("id", ownerId)
    .not("archived_at", "is", null)
    .maybeSingle();

  if (error) throw new Error(`Gagal memuat klien arsip: ${error.message}`);
  if (!data) throw new PatientError("Klien arsip tidak ditemukan.");
  const owner = data as OwnerDetail & { archived_at: string };

  const { data: conflict, error: conflictError } = await supabase
    .from("clients")
    .select("id")
    .eq("phone", owner.phone)
    .is("archived_at", null)
    .neq("id", ownerId)
    .limit(1)
    .maybeSingle();

  if (conflictError) throw new Error(`Gagal memeriksa nomor klien: ${conflictError.message}`);
  if (conflict) {
    throw new PatientError(
      "Nomor telepon sudah dipakai klien aktif lain. Arsipkan klien tersebut dulu.",
    );
  }

  // Arsip klien menandai semua hewannya dengan timestamp yang sama.
  const { error: petError } = await supabase
    .from("pets")
    .update({ archived_at: null })
    .eq("client_id", ownerId)
    .eq("archived_at", owner.archived_at);

  if (petError) {
    if (petError.code === "23505") {
      throw new PatientError(
        "Ada nama hewan yang sudah dipakai hewan aktif lain. Rapikan dulu sebelum memulihkan.",
      );
    }
    throw new Error(`Gagal memulihkan hewan: ${petError.message}`);
  }

  const { error: ownerError } = await supabase
    .from("clients")
    .update({ archived_at: null })
    .eq("id", ownerId);

  if (ownerError) throw new Error(`Gagal memulihkan klien: ${ownerError.message}`);

  return owner;
}

/** Arsipkan satu hewan (soft delete); riwayat medis tetap tersimpan. */
export async function archivePet(petId: string): Promise<void> {
  const supabase = await getSupabaseServerClient();
  const { error } = await supabase
    .from("pets")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", petId);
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

/** Klien + hewan untuk dropdown check-in. */
export type OwnerPetOption = {
  client_id: string;
  pet_id: string;
  pet_name: string;
  species: string;
  client_name: string;
  client_phone: string;
};

export async function listOwnerPetOptions(): Promise<OwnerPetOption[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_patient_directory")
    .select("pet_id, client_id, pet_name, species, client_name, client_phone")
    .is("archived_at", null)
    .order("client_name")
    .order("pet_name");

  if (error) throw new Error(`Gagal memuat daftar klien & hewan: ${error.message}`);
  return (data ?? []) as unknown as OwnerPetOption[];
}

/** Cari klien berdasarkan nomor telepon (sudah dinormalisasi 62…). */
export async function findOwnerByPhone(phone: string): Promise<OwnerDetail | null> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("clients")
    .select("id, full_name, phone, email, address, notes, photo_path, created_at")
    .eq("phone", phone)
    .is("archived_at", null)
    .maybeSingle();

  if (error) throw new Error(`Gagal mencari klien: ${error.message}`);
  return (data as OwnerDetail | null) ?? null;
}

/** Buat klien baru (resepsionis boleh menambah). */
export async function insertOwnerMinimal(input: {
  full_name: string;
  phone: string;
  email: string | null;
}): Promise<string> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("clients")
    .insert(input)
    .select("id")
    .single();

  if (error) throw error;
  return (data as { id: string }).id;
}

/** Cari hewan milik satu klien berdasarkan nama (case-insensitive). */
export async function findPetByOwnerAndName(
  ownerId: string,
  name: string,
): Promise<PetRecord | null> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("pets")
    .select(
      "id, client_id, name, species, breed, sex, birth_date, weight_kg, color, " +
        "microchip, notes, photo_path, archived_at",
    )
    .eq("client_id", ownerId)
    .ilike("name", name)
    .is("archived_at", null)
    .order("name")
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(`Gagal mencari hewan: ${error.message}`);
  return (data as PetRecord | null) ?? null;
}

/** Buat hewan baru untuk klien yang sudah ada. */
export async function insertPetMinimal(
  ownerId: string,
  input: { name: string; species: string; breed: string | null; sex: string },
): Promise<string> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("pets")
    .insert({ ...input, client_id: ownerId })
    .select("id")
    .single();

  if (error) throw error;
  return (data as { id: string }).id;
}
