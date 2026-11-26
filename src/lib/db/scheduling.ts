import type { ScheduleRuleInput, TimeOffInput } from "@/lib/domain/scheduling";
import { wibInputToIso } from "@/lib/domain/scheduling";
import { getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Akses database jadwal dokter (staf).
 *
 * Halaman publik memakai `public-booking.ts` dengan client anon; file ini
 * memakai cookie sesi sehingga RLS staf ikut berlaku.
 */

export type ScheduleRow = {
  id: string;
  staff_id: string;
  weekday: number;
  start_time: string;
  end_time: string;
  slot_minutes: number;
  active: boolean;
};

export type TimeOffRow = {
  id: string;
  staff_id: string;
  starts_at: string;
  ends_at: string;
  reason: string | null;
};

/** Postgres `time` datang sebagai `09:00:00`; domain memakai `09:00`. */
function clock(value: string): string {
  return value.slice(0, 5);
}

export async function listScheduleRules(): Promise<ScheduleRow[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("doctor_schedules")
    .select("id, staff_id, weekday, start_time, end_time, slot_minutes, active")
    .order("weekday")
    .order("start_time");

  if (error) throw new Error(`Gagal memuat jadwal dokter: ${error.message}`);

  return ((data ?? []) as ScheduleRow[]).map((row) => ({
    ...row,
    start_time: clock(row.start_time),
    end_time: clock(row.end_time),
  }));
}

/** Cuti/izin yang belum berakhir, urut dari yang paling dekat. */
export async function listTimeOff(): Promise<TimeOffRow[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("staff_time_off")
    .select("id, staff_id, starts_at, ends_at, reason")
    .gte("ends_at", new Date().toISOString())
    .order("starts_at");

  if (error) throw new Error(`Gagal memuat jam libur: ${error.message}`);
  return (data ?? []) as TimeOffRow[];
}

export async function insertScheduleRule(input: ScheduleRuleInput): Promise<string> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("doctor_schedules")
    .insert({
      staff_id: input.staff_id,
      weekday: input.weekday,
      start_time: input.start_time,
      end_time: input.end_time,
      slot_minutes: input.slot_minutes,
    })
    .select("id")
    .single();

  if (error) throw error;
  return (data as { id: string }).id;
}

export async function setScheduleRuleActive(id: string, active: boolean): Promise<void> {
  const supabase = await getSupabaseServerClient();
  const { error } = await supabase.from("doctor_schedules").update({ active }).eq("id", id);
  if (error) throw error;
}

export async function insertTimeOff(input: TimeOffInput): Promise<string> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("staff_time_off")
    .insert({
      staff_id: input.staff_id,
      starts_at: wibInputToIso(input.start),
      ends_at: wibInputToIso(input.end),
      reason: input.reason,
    })
    .select("id")
    .single();

  if (error) throw error;
  return (data as { id: string }).id;
}

/** Hapus jam libur; mengembalikan baris yang terhapus untuk audit. */
export async function deleteTimeOff(id: string): Promise<TimeOffRow | null> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("staff_time_off")
    .delete()
    .eq("id", id)
    .select("id, staff_id, starts_at, ends_at, reason")
    .maybeSingle();

  if (error) throw error;
  return (data as TimeOffRow | null) ?? null;
}
