import { getSupabaseServerClient } from "@/lib/supabase/server";

export type VaccineProgram = { id: string; code: string; name: string; species: string | null; booster_interval_days: number | null };
export type VaccineDue = { pet_id: string; program_id: string; program_name: string; administered_on: string; next_due_on: string; days_until_due: number };
export type VaccinationRow = { id: string; pet_id: string; program_id: string; program_name: string; administered_on: string; next_due_on: string | null; certificate_number: string | null; notes: string | null; administered_by_name: string | null };
export type PetOption = { id: string; name: string; species: string; client_name: string };
export type VaccinationCard = { pet: { id: string; name: string; species: string; client_name: string }; vaccinations: VaccinationRow[] };

export async function listVaccinePrograms() {
  const { data, error } = await (await getSupabaseServerClient()).from("vaccine_programs").select("id, code, name, species, booster_interval_days").eq("active", true).order("name");
  if (error) throw new Error(`Gagal memuat program vaksin: ${error.message}`);
  return (data ?? []) as VaccineProgram[];
}

export async function listVaccineDue() {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase.from("v_pet_vaccine_due").select("pet_id, program_id, program_name, administered_on, next_due_on, days_until_due").order("next_due_on").limit(100);
  if (error) throw new Error(`Gagal memuat vaksin jatuh tempo: ${error.message}`);
  return (data ?? []) as VaccineDue[];
}

export async function listPetsForVaccination() {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase.from("v_patient_directory").select("pet_id, pet_name, species, client_name").is("archived_at", null).order("pet_name").limit(200);
  if (error) throw new Error(`Gagal memuat hewan: ${error.message}`);
  return (data ?? []).map((row) => ({ id: row.pet_id as string, name: row.pet_name as string, species: row.species as string, client_name: row.client_name as string }));
}

export async function listVaccinations(petId?: string) {
  const supabase = await getSupabaseServerClient();
  let query = supabase.from("vaccinations").select("id, pet_id, program_id, administered_on, next_due_on, certificate_number, notes, vaccine_programs(name), staff:administered_by(full_name)").order("administered_on", { ascending: false }).limit(100);
  if (petId) query = query.eq("pet_id", petId);
  const { data, error } = await query;
  if (error) throw new Error(`Gagal memuat riwayat vaksin: ${error.message}`);
  return (data ?? []).map((row) => { const program = Array.isArray(row.vaccine_programs) ? row.vaccine_programs[0] : row.vaccine_programs; const staff = Array.isArray(row.staff) ? row.staff[0] : row.staff; return { ...row, program_name: program?.name ?? "-", administered_by_name: staff?.full_name ?? null } as VaccinationRow; });
}

export async function getVaccinationCard(petId: string): Promise<VaccinationCard | null> {
  const supabase = await getSupabaseServerClient();
  const [{ data: pet, error: petError }, vaccinations] = await Promise.all([
    supabase.from("pets").select("id, name, species, clients(full_name)").eq("id", petId).maybeSingle(),
    listVaccinations(petId),
  ]);
  if (petError) throw new Error(`Gagal memuat hewan: ${petError.message}`);
  if (!pet) return null;
  const owner = Array.isArray(pet.clients) ? pet.clients[0] : pet.clients;
  return { pet: { id: pet.id as string, name: pet.name as string, species: pet.species as string, client_name: owner?.full_name ?? "-" }, vaccinations };
}

export async function insertVaccination(input: Record<string, unknown>, administeredBy: string) {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase.from("vaccinations").insert({ ...input, batch_id: input.batch_id || null, administered_by: administeredBy }).select("id, pet_id, program_id, administered_on, next_due_on").single();
  if (error) throw new Error(`Gagal mencatat vaksin: ${error.message}`);
  return data as { id: string; pet_id: string; program_id: string; administered_on: string; next_due_on: string | null };
}
