import { getSupabaseServerClient } from "@/lib/supabase/server";
import {
  BoardingError,
  type BoardingNoteInput,
  type BoardingStayInput,
  type KennelInput,
  type KennelUpdateInput,
} from "@/lib/domain/boarding";

export type Kennel = {
  id: string;
  code: string;
  kind: string;
  capacity: number;
  size_label: string | null;
  daily_rate: number;
  active: boolean;
};

export type BoardingStay = {
  id: string;
  pet_id: string;
  pet_name: string;
  pet_species: string;
  kennel_id: string | null;
  kennel_code: string | null;
  visit_id: string | null;
  kind: "inap" | "penitipan";
  admitted_at: string;
  discharged_at: string | null;
  daily_rate: number;
  status: "active" | "discharged" | "cancelled";
  notes: string | null;
};

export type BoardingLog = {
  id: string;
  stay_id: string;
  kind: "note" | "feeding" | "medication" | "vitals" | "photo";
  body: string | null;
  recorded_at: string;
  recorded_by_name: string | null;
};

/** Relasi many-to-one bisa dikembalikan PostgREST sebagai objek atau array. */
function one<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

export async function listKennels(includeInactive = false): Promise<Kennel[]> {
  let query = (await getSupabaseServerClient())
    .from("kennels")
    .select("id, code, kind, capacity, size_label, daily_rate, active")
    .order("code");
  if (!includeInactive) query = query.eq("active", true);
  const { data, error } = await query;
  if (error) throw new Error(`Gagal memuat kandang: ${error.message}`);
  return (data ?? []) as Kennel[];
}

export async function insertKennel(input: KennelInput) {
  const { data, error } = await (await getSupabaseServerClient())
    .from("kennels")
    .insert(input)
    .select("id, code, kind, capacity, size_label, daily_rate, active")
    .single();
  if (error) throw error;
  return data as Kennel;
}

export async function updateKennel(input: KennelUpdateInput) {
  const { id, ...values } = input;
  const { data, error } = await (await getSupabaseServerClient())
    .from("kennels")
    .update(values)
    .eq("id", id)
    .select("id, code, kind, capacity, size_label, daily_rate, active")
    .maybeSingle();
  if (error) throw error;
  return data as Kennel | null;
}

export async function listBoardingStays(limit = 50): Promise<BoardingStay[]> {
  const { data, error } = await (await getSupabaseServerClient())
    .from("boarding_stays")
    .select(
      "id, pet_id, kennel_id, kind, visit_id, admitted_at, discharged_at, daily_rate, status, notes, pets(name, species), kennels(code)",
    )
    .order("admitted_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Gagal memuat rawat inap: ${error.message}`);
  return (data ?? []).map((row) => {
    const pet = one(row.pets);
    const kennel = one(row.kennels);
    return {
      id: row.id as string,
      pet_id: row.pet_id as string,
      pet_name: pet?.name ?? "-",
      pet_species: pet?.species ?? "-",
      kennel_id: (row.kennel_id as string | null) ?? null,
      kennel_code: kennel?.code ?? null,
      visit_id: (row.visit_id as string | null) ?? null,
      kind: row.kind as BoardingStay["kind"],
      admitted_at: row.admitted_at as string,
      discharged_at: (row.discharged_at as string | null) ?? null,
      daily_rate: Number(row.daily_rate ?? 0),
      status: row.status as BoardingStay["status"],
      notes: (row.notes as string | null) ?? null,
    };
  });
}

export async function listBoardingLogs(stayIds: string[], limit = 200): Promise<BoardingLog[]> {
  if (stayIds.length === 0) return [];
  const { data, error } = await (await getSupabaseServerClient())
    .from("boarding_logs")
    .select("id, stay_id, kind, body, recorded_at, staff:recorded_by(full_name)")
    .in("stay_id", stayIds)
    .order("recorded_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Gagal memuat catatan harian: ${error.message}`);
  return (data ?? []).map((row) => {
    const staff = one(row.staff);
    return {
      id: row.id as string,
      stay_id: row.stay_id as string,
      kind: row.kind as BoardingLog["kind"],
      body: (row.body as string | null) ?? null,
      recorded_at: row.recorded_at as string,
      recorded_by_name: staff?.full_name ?? null,
    };
  });
}

export async function insertBoarding(input: BoardingStayInput, createdBy: string) {
  const supabase = await getSupabaseServerClient();
  const { data: kennel, error: kennelError } = await supabase
    .from("kennels")
    .select("id, active")
    .eq("id", input.kennel_id)
    .maybeSingle();
  if (kennelError) throw kennelError;
  if (!kennel || !kennel.active) throw new BoardingError("Kandang tidak aktif atau tidak ditemukan.");

  if (input.visit_id) {
    const { data: visit, error: visitError } = await supabase
      .from("visits")
      .select("id, pet_id")
      .eq("id", input.visit_id)
      .maybeSingle();
    if (visitError) throw visitError;
    if (!visit || visit.pet_id !== input.pet_id) {
      throw new BoardingError("Kunjungan tidak cocok dengan hewan yang dipilih.");
    }
  }

  const { data, error } = await supabase
    .from("boarding_stays")
    .insert({
      pet_id: input.pet_id,
      visit_id: input.visit_id || null,
      kennel_id: input.kennel_id,
      kind: input.kind,
      admitted_at: input.admitted_on,
      daily_rate: input.daily_rate,
      notes: input.notes || null,
      created_by: createdBy,
    })
   .select("id, pet_id, kennel_id, visit_id, status, admitted_at")
    .single();
  if (error) throw error;
   return data as { id: string; pet_id: string; kennel_id: string | null; visit_id: string | null; status: string; admitted_at: string };
}

export async function insertBoardingNote(input: BoardingNoteInput, recordedBy: string) {
  const supabase = await getSupabaseServerClient();
  const { data: stay, error: stayError } = await supabase
    .from("boarding_stays")
    .select("id, status")
    .eq("id", input.stay_id)
    .maybeSingle();
  if (stayError) throw stayError;
  if (!stay || stay.status !== "active") throw new BoardingError("Hunian sudah tidak aktif.");

  const { data, error } = await supabase
    .from("boarding_logs")
    .insert({ ...input, recorded_by: recordedBy })
    .select("id, stay_id, kind, recorded_at")
    .single();
  if (error) throw error;
  return data as { id: string; stay_id: string; kind: string; recorded_at: string };
}

/** Tandai hunian pulang. Hanya hunian `active` yang bisa diubah. */
export async function dischargeStay(stayId: string, dischargedAt: string) {
  const { data, error } = await (await getSupabaseServerClient())
    .from("boarding_stays")
    .update({ status: "discharged", discharged_at: dischargedAt })
    .eq("id", stayId)
    .eq("status", "active")
    .select("id, status, discharged_at, visit_id, kind")
    .maybeSingle();
  if (error) throw error;
  return data as {
    id: string;
    status: string;
    discharged_at: string;
    visit_id: string | null;
    kind: "inap" | "penitipan";
  } | null;
}
