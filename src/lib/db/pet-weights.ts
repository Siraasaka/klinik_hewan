import { getSupabaseServerClient } from "@/lib/supabase/server";

/** Satu baris riwayat penimbangan. `weight_kg` bisa string dari numeric(5,2). */
export type PetWeightEntry = {
  id: string;
  weight_kg: number | string;
  measured_at: string;
  recorded_by_name: string | null;
  recorded_by_role: string | null;
};

/**
 * Riwayat berat satu hewan, terbaru dulu (maks 100 dari RPC `list_pet_weights`).
 * RPC sekaligus membawa nama pencatat yang tidak terbaca lewat RLS staff biasa.
 */
export async function listPetWeights(petId: string): Promise<PetWeightEntry[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase.rpc("list_pet_weights", {
    p_pet_id: petId,
  });
  if (error) throw new Error(`Gagal memuat riwayat berat: ${error.message}`);
  return (data ?? []) as PetWeightEntry[];
}

/**
 * Catat berat ke ledger `pet_weights` hanya bila berbeda dari penimbangan
 * terakhir, supaya menyimpan data hewan tanpa mengubah berat tidak menambah baris.
 */
export async function recordPetWeight(
  petId: string,
  weightKg: number,
  recordedBy: string | null,
): Promise<void> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("pet_weights")
    .select("weight_kg")
    .eq("pet_id", petId)
    .order("measured_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;

  const last = (data as { weight_kg: number | string } | null)?.weight_kg;
  if (last != null && Number(last) === weightKg) return;

  const { error: insertError } = await supabase
    .from("pet_weights")
    .insert({ pet_id: petId, weight_kg: weightKg, recorded_by: recordedBy });
  if (insertError) throw insertError;
}
