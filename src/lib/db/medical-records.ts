import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { DiagnosisInput, TreatmentInput } from "@/lib/domain/medical-record";
import { PAGE_SIZE } from "@/lib/domain/pagination";
import { sanitizeSearch } from "@/lib/db/patients";

/**
 * Satu-satunya lapisan akses database untuk rekam medis.
 * Semua query memakai cookie sesi sehingga RLS staf ikut berlaku.
 */

export type MedicalRecordRow = {
  id: string;
  visit_id: string;
  pet_id: string;
  author_id: string;
  subjective: string | null;
  objective: string | null;
  assessment: string | null;
  plan: string | null;
  follow_up_on: string | null;
  supersedes_id: string | null;
  superseded_at: string | null;
  superseded_by: string | null;
  created_at: string;
};

export type DiagnosisRow = {
  id: string;
  medical_record_id: string;
  code: string | null;
  name: string;
  is_primary: boolean;
  notes: string | null;
};

export type TreatmentRow = {
  id: string;
  medical_record_id: string;
  name: string;
  notes: string | null;
  performed_by: string | null;
  performed_at: string;
};

export type PetMedicalHistoryRecord = MedicalRecordRow & {
  diagnoses: DiagnosisRow[];
  treatments: TreatmentRow[];
};

export type PetMedicalHistory = {
  visit_id: string;
  status: string;
  scheduled_at: string | null;
  created_at: string;
  chief_complaint: string | null;
  doctor_name: string | null;
  records: PetMedicalHistoryRecord[];
};

type RawHistoryVisit = {
  id: string;
  status: string;
  scheduled_at: string | null;
  created_at: string;
  chief_complaint: string | null;
  staff: { full_name: string } | { full_name: string }[] | null;
  medical_records:
    | (MedicalRecordRow & {
        diagnoses: DiagnosisRow[] | null;
        treatments: TreatmentRow[] | null;
      })[]
    | null;
};

/** Relasi many-to-one bisa dikembalikan PostgREST sebagai objek atau array. */
function one<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

/** Baca rekam medis untuk satu kunjungan (termasuk revisi). */
export async function listMedicalRecordsByVisit(visitId: string): Promise<MedicalRecordRow[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("medical_records")
    .select(
      "id, visit_id, pet_id, author_id, subjective, objective, assessment, plan, " +
        "follow_up_on, supersedes_id, superseded_at, superseded_by, created_at"
    )
    .eq("visit_id", visitId)
    .order("created_at", { ascending: true });

  if (error) throw new Error(`Gagal memuat rekam medis: ${error.message}`);
  return (data ?? []) as unknown as MedicalRecordRow[];
}

/** Baca satu rekam medis. */
export async function getMedicalRecord(id: string): Promise<MedicalRecordRow | null> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("medical_records")
    .select(
      "id, visit_id, pet_id, author_id, subjective, objective, assessment, plan, " +
        "follow_up_on, supersedes_id, superseded_at, superseded_by, created_at"
    )
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(`Gagal memuat rekam medis: ${error.message}`);
  return (data as MedicalRecordRow | null) ?? null;
}

export type MedicalRecordArchiveRow = {
  id: string;
  visit_id: string;
  created_at: string;
  assessment: string | null;
  pet_name: string;
  species: string;
  client_name: string;
  author_name: string | null;
};

export type MedicalRecordArchivePage = {
  rows: MedicalRecordArchiveRow[];
  total: number;
};

type RawArchiveRow = {
  id: string;
  visit_id: string;
  created_at: string;
  assessment: string | null;
  pets:
    | {
        name: string;
        species: string;
        clients: { full_name: string } | { full_name: string }[] | null;
      }
    | {
        name: string;
        species: string;
        clients: { full_name: string } | { full_name: string }[] | null;
      }[];
  staff: { full_name: string } | { full_name: string }[] | null;
};

/**
 * Satu halaman arsip rekam medis (terbaru dulu), seluruh waktu.
 * Pencarian menyaring nama hewan atau nama klien di server.
 */
export async function listMedicalRecordArchive(
  query: string,
  page: number,
): Promise<MedicalRecordArchivePage> {
  const supabase = await getSupabaseServerClient();
  const q = sanitizeSearch(query);
  const from = (page - 1) * PAGE_SIZE;

  // PostgREST menolak kolom relasi di dalam logic tree `or`, jadi pencarian
  // disaring lewat view direktori dulu (pola sama dengan `searchPatients`).
  // shortcut: maksimal 200 hewan per pencarian, cukup untuk satu klinik.
  let petIds: string[] | null = null;
  if (q) {
    const { data: matches, error: matchError } = await supabase
      .from("v_patient_directory")
      .select("pet_id")
      .or(`pet_name.ilike.%${q}%,client_name.ilike.%${q}%`)
      .limit(200);

    if (matchError) throw new Error(`Gagal mencari arsip rekam medis: ${matchError.message}`);
    petIds = (matches ?? []).map((row) => row.pet_id as string);
    if (petIds.length === 0) return { rows: [], total: 0 };
  }

  let request = supabase
    .from("medical_records")
    .select(
      "id, visit_id, created_at, assessment, " +
        "pets!inner(name, species, clients(full_name)), staff:author_id(full_name)",
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .range(from, from + PAGE_SIZE - 1);

  if (petIds) {
    request = request.in("pet_id", petIds);
  }

  const { data, count, error } = await request;
  if (error) throw new Error(`Gagal memuat arsip rekam medis: ${error.message}`);

  return {
    total: count ?? 0,
    rows: ((data ?? []) as unknown as RawArchiveRow[]).map((row) => {
      const pet = one(row.pets);
      return {
        id: row.id,
        visit_id: row.visit_id,
        created_at: row.created_at,
        assessment: row.assessment,
        pet_name: pet?.name ?? "—",
        species: pet?.species ?? "",
        client_name: one(pet?.clients)?.full_name ?? "—",
        author_name: one(row.staff)?.full_name ?? null,
      };
    }),
  };
}

/** Baca diagnosis untuk satu rekam medis. */
export async function listDiagnosesByRecord(recordId: string): Promise<DiagnosisRow[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("diagnoses")
    .select("id, medical_record_id, code, name, is_primary, notes")
    .eq("medical_record_id", recordId)
    .order("is_primary", { ascending: false })
    .order("name", { ascending: true });

  if (error) throw new Error(`Gagal memuat diagnosis: ${error.message}`);
  return (data ?? []) as unknown as DiagnosisRow[];
}

/** Baca tindakan untuk satu rekam medis. */
export async function listTreatmentsByRecord(recordId: string): Promise<TreatmentRow[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("treatments")
    .select("id, medical_record_id, name, notes, performed_by, performed_at")
    .eq("medical_record_id", recordId)
    .order("performed_at", { ascending: true });

  if (error) throw new Error(`Gagal memuat tindakan: ${error.message}`);
  return (data ?? []) as unknown as TreatmentRow[];
}

/**
 * Riwayat medis satu hewan: kunjungan → rekam medis → diagnosis & tindakan.
 * RLS tetap berlaku; peran tanpa izin baca akan mendapat daftar kosong.
 */
export async function listMedicalHistoryByPet(petId: string): Promise<PetMedicalHistory[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("visits")
    .select(
      "id, status, scheduled_at, created_at, chief_complaint, staff:doctor_id(full_name), " +
        "medical_records(id, visit_id, pet_id, author_id, subjective, objective, assessment, plan, " +
        "follow_up_on, supersedes_id, superseded_at, superseded_by, created_at, " +
        "diagnoses(id, medical_record_id, code, name, is_primary, notes), " +
        "treatments(id, medical_record_id, name, notes, performed_by, performed_at))",
    )
    .eq("pet_id", petId)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) throw new Error(`Gagal memuat riwayat medis: ${error.message}`);

  return ((data ?? []) as unknown as RawHistoryVisit[]).map((row) => {
    const doctor = one(row.staff);
    const records = (row.medical_records ?? [])
      .map((record) => ({
        ...record,
        diagnoses: [...(record.diagnoses ?? [])].sort(
          (a, b) =>
            Number(b.is_primary) - Number(a.is_primary) ||
            a.name.localeCompare(b.name),
        ),
        treatments: [...(record.treatments ?? [])].sort((a, b) =>
          a.performed_at.localeCompare(b.performed_at),
        ),
      }))
      .sort((a, b) => a.created_at.localeCompare(b.created_at));

    return {
      visit_id: row.id,
      status: row.status,
      scheduled_at: row.scheduled_at,
      created_at: row.created_at,
      chief_complaint: row.chief_complaint,
      doctor_name: doctor?.full_name ?? null,
      records,
    };
  });
}

/** Insert rekam medis baru (atau revisi dengan supersedes_id). Hanya dokter. */
export async function insertMedicalRecord(input: {
  visit_id: string;
  pet_id: string;
  author_id: string;
  subjective: string | null;
  objective: string | null;
  assessment: string | null;
  plan: string | null;
  follow_up_on: string | null;
  supersedes_id: string | null;
}): Promise<string> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("medical_records")
    .insert(input)
    .select("id")
    .single();

  if (error) throw error;
  return (data as { id: string }).id;
}

/** Insert diagnosis. Hanya dokter. */
export async function insertDiagnosis(input: DiagnosisInput & { medical_record_id: string }): Promise<string> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("diagnoses")
    .insert(input)
    .select("id")
    .single();

  if (error) throw error;
  return (data as { id: string }).id;
}

/** Insert tindakan. Dokter & paramedis. */
export async function insertTreatment(input: TreatmentInput & { medical_record_id: string; performed_by: string }): Promise<string> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("treatments")
    .insert(input)
    .select("id")
    .single();

  if (error) throw error;
  return (data as { id: string }).id;
}

/** Baca alergi aktif hewan untuk peringatan. */
export type PetAllergyRow = {
  id: string;
  pet_id: string;
  allergen: string;
  reaction: string | null;
  severity: string;
  active: boolean;
};

export async function getActiveAllergies(petId: string): Promise<PetAllergyRow[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("pet_allergies")
    .select("id, pet_id, allergen, reaction, severity, active")
    .eq("pet_id", petId)
    .eq("active", true)
    .order("severity");

  if (error) throw new Error(`Gagal memuat alergi: ${error.message}`);
  return (data ?? []) as unknown as PetAllergyRow[];
}

/** Baca detail kunjungan untuk validasi. */
export type VisitSummary = {
  id: string;
  status: string;
  priority: boolean;
  pet_id: string;
  doctor_id: string | null;
};

export async function getVisitForMedicalRecord(visitId: string): Promise<VisitSummary | null> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("visits")
    .select("id, status, priority, pet_id, doctor_id")
    .eq("id", visitId)
    .maybeSingle();

  if (error) throw new Error(`Gagal memuat kunjungan: ${error.message}`);
  return (data as VisitSummary | null) ?? null;
}