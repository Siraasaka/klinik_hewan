import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { DiagnosisInput, TreatmentInput } from "@/lib/domain/medical-record";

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