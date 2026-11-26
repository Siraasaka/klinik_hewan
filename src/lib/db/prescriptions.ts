import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { PrescriptionItemDraftInput } from "@/lib/domain/prescription";

/**
 * Satu-satunya lapisan akses database untuk resep.
 * Semua query memakai cookie sesi sehingga RLS staf ikut berlaku.
 */

export type PrescriptionRow = {
  id: string;
  visit_id: string;
  pet_id: string;
  vet_id: string;
  status: "draft" | "final" | "dispensed" | "cancelled";
  notes: string | null;
  dispensed_at: string | null;
  dispensed_by: string | null;
  created_at: string;
  updated_at: string;
};

export type PrescriptionItemRow = {
  id: string;
  prescription_id: string;
  drug_id: string;
  drug_name_snapshot: string;
  calculated_dose_mg: number | null;
  approved_dose_mg: number | null;
  approved_dose_ml: number | null;
  approved_by: string | null;
  approved_at: string | null;
  frequency: string;
  duration_days: number;
  quantity: number;
  instructions: string | null;
  created_at: string;
};

/** Baca resep untuk satu kunjungan. */
export async function listPrescriptionsByVisit(visitId: string): Promise<PrescriptionRow[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("prescriptions")
    .select(
      "id, visit_id, pet_id, vet_id, status, notes, dispensed_at, dispensed_by, created_at, updated_at",
    )
    .eq("visit_id", visitId)
    .order("created_at", { ascending: true });

  if (error) throw new Error(`Gagal memuat resep: ${error.message}`);
  return (data ?? []) as unknown as PrescriptionRow[];
}

/** Baca satu resep. */
export async function getPrescription(id: string): Promise<PrescriptionRow | null> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("prescriptions")
    .select(
      "id, visit_id, pet_id, vet_id, status, notes, dispensed_at, dispensed_by, created_at, updated_at",
    )
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(`Gagal memuat resep: ${error.message}`);
  return (data as PrescriptionRow | null) ?? null;
}

/** Baca item resep. */
export async function listPrescriptionItems(prescriptionId: string): Promise<PrescriptionItemRow[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("prescription_items")
    .select(
      "id, prescription_id, drug_id, drug_name_snapshot, calculated_dose_mg, approved_dose_mg, approved_dose_ml, approved_by, approved_at, frequency, duration_days, quantity, instructions, created_at",
    )
    .eq("prescription_id", prescriptionId)
    .order("created_at", { ascending: true });

  if (error) throw new Error(`Gagal memuat item resep: ${error.message}`);
  return (data ?? []) as unknown as PrescriptionItemRow[];
}

/** Baca satu item resep. */
export async function getPrescriptionItem(id: string): Promise<PrescriptionItemRow | null> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("prescription_items")
    .select(
      "id, prescription_id, drug_id, drug_name_snapshot, calculated_dose_mg, approved_dose_mg, approved_dose_ml, approved_by, approved_at, frequency, duration_days, quantity, instructions, created_at",
    )
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(`Gagal memuat item resep: ${error.message}`);
  return (data as PrescriptionItemRow | null) ?? null;
}

/** Baca obat aktif untuk dropdown. */
export type DrugRow = {
  id: string;
  name: string;
  generic: string | null;
  form: string;
  strength: string | null;
  unit: string;
  concentration_mg_per_ml: number | null;
};

export async function listActiveDrugs(): Promise<DrugRow[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("drugs")
    .select("id, name, generic, form, strength, unit, concentration_mg_per_ml")
    .eq("active", true)
    .order("name", { ascending: true });

  if (error) throw new Error(`Gagal memuat daftar obat: ${error.message}`);
  return (data ?? []) as unknown as DrugRow[];
}

/** Insert resep baru (status draft). Hanya dokter. */
export async function insertPrescription(input: {
  visit_id: string;
  pet_id: string;
  vet_id: string;
  status: "draft";
  notes: string | null;
}): Promise<string> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("prescriptions")
    .insert(input)
    .select("id")
    .single();

  if (error) throw error;
  return (data as { id: string }).id;
}

/** Insert item resep. Hanya dokter. */
export async function insertPrescriptionItem(
  input: PrescriptionItemDraftInput & { prescription_id: string; drug_name_snapshot: string },
): Promise<string> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("prescription_items")
    .insert(input)
    .select("id")
    .single();

  if (error) throw error;
  return (data as { id: string }).id;
}

/** Update status resep (mis. draft → final). Hanya dokter. */
export async function updatePrescriptionStatus(
  prescriptionId: string,
  status: "final" | "dispensed" | "cancelled",
): Promise<void> {
  const supabase = await getSupabaseServerClient();
  const { error } = await supabase
    .from("prescriptions")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", prescriptionId);

  if (error) throw error;
}

/** Satu alokasi batch pada dispense FIFO. */
export type DispenseAllocation = {
  drug_id: string;
  batch_id: string;
  quantity: number;
  expiry_date: string;
};

export type DispenseResult = {
  prescription_id: string;
  total_quantity: number;
  allocations: DispenseAllocation[];
};

/**
 * Serahkan resep final + potong stok FIFO.
 *
 * Seluruh pekerjaan (validasi status, pemotongan stok per batch, update status)
 * berjalan di dalam satu fungsi DB `dispense_prescription` sehingga atomik.
 * Fungsi DB menolak peran selain dokter/paramedis aktif.
 */
export async function dispensePrescription(prescriptionId: string): Promise<DispenseResult> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase.rpc("dispense_prescription", {
    p_prescription_id: prescriptionId,
  });

  if (error) throw new Error(error.message);
  return data as DispenseResult;
}

/** Update item resep (mis. approve dosis). Hanya dokter. */
export async function updatePrescriptionItem(
  itemId: string,
  input: {
    approved_dose_mg: number;
    approved_dose_ml: number | null;
    approved_by: string;
  },
): Promise<void> {
  const supabase = await getSupabaseServerClient();
  const { error } = await supabase
    .from("prescription_items")
    .update({
      approved_dose_mg: input.approved_dose_mg,
      approved_dose_ml: input.approved_dose_ml,
      approved_by: input.approved_by,
      approved_at: new Date().toISOString(),
    })
    .eq("id", itemId);

  if (error) throw error;
}

/** Baca detail kunjungan untuk validasi resep. */
export type VisitForPrescription = {
  id: string;
  status: string;
  pet_id: string;
  doctor_id: string | null;
};

export async function getVisitForPrescription(visitId: string): Promise<VisitForPrescription | null> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("visits")
    .select("id, status, pet_id, doctor_id")
    .eq("id", visitId)
    .maybeSingle();

  if (error) throw new Error(`Gagal memuat kunjungan: ${error.message}`);
  return (data as VisitForPrescription | null) ?? null;
}

/** Baca hewan untuk nama dan berat (untuk kalkulasi dosis). */
export type PetForPrescription = {
  id: string;
  name: string;
  weight_kg: number | null;
};

export async function getPetForPrescription(petId: string): Promise<PetForPrescription | null> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("pets")
    .select("id, name, weight_kg")
    .eq("id", petId)
    .maybeSingle();

  if (error) throw new Error(`Gagal memuat hewan: ${error.message}`);
  return (data as PetForPrescription | null) ?? null;
}