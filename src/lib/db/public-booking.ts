import { dayRange } from "@/lib/domain/scheduling";
import { getSupabasePublicClient } from "@/lib/supabase/public";


export type DoctorOption = {
  id: string;
  full_name: string;
  title: string | null;
};

export type PublicScheduleRow = {
  id: string;
  staff_id: string;
  weekday: number;
  start_time: string;
  end_time: string;
  slot_minutes: number;
};

export type PublicTimeOffRow = {
  staff_id: string;
  starts_at: string;
  ends_at: string;
};

export type PublicBookedSlot = {
  doctor_id: string;
  scheduled_at: string;
  scheduled_end_at: string;
};

export type ServiceOption = {
  id: string;
  name: string;
  category: string;
  duration_minutes: number;
};

export async function listDoctors(): Promise<DoctorOption[]> {
  const supabase = getSupabasePublicClient();
  const { data, error } = await supabase
    .from("v_public_doctors")
    .select("id, full_name, title")
    .order("full_name");

  if (error) throw new Error(`Gagal memuat daftar dokter: ${error.message}`);
  return (data ?? []) as DoctorOption[];
}

export async function listPublicSchedule(): Promise<PublicScheduleRow[]> {
  const supabase = getSupabasePublicClient();
  const { data, error } = await supabase
    .from("v_public_schedule")
    .select("id, staff_id, weekday, start_time, end_time, slot_minutes")
    .order("weekday")
    .order("start_time");

  if (error) throw new Error(`Gagal memuat jadwal dokter: ${error.message}`);

  return ((data ?? []) as PublicScheduleRow[]).map((row) => ({
    ...row,
    start_time: row.start_time.slice(0, 5),
    end_time: row.end_time.slice(0, 5),
  }));
}

export async function listPublicTimeOff(): Promise<PublicTimeOffRow[]> {
  const supabase = getSupabasePublicClient();
  const { data, error } = await supabase
    .from("v_public_time_off")
    .select("staff_id, starts_at, ends_at")
    .order("starts_at");

  if (error) throw new Error(`Gagal memuat jam libur: ${error.message}`);
  return (data ?? []) as PublicTimeOffRow[];
}

export async function listPublicBookedSlots(date: string): Promise<PublicBookedSlot[]> {
  const { from, to } = dayRange(date);
  const supabase = getSupabasePublicClient();
  const { data, error } = await supabase
    .from("v_public_booked_slots")
    .select("doctor_id, scheduled_at, scheduled_end_at")
    .gte("scheduled_at", from)
    .lt("scheduled_at", to);

  if (error) throw new Error(`Gagal memuat slot terisi: ${error.message}`);
  return (data ?? []) as PublicBookedSlot[];
}

export async function listServices(): Promise<ServiceOption[]> {
  const supabase = getSupabasePublicClient();
  const { data, error } = await supabase
    .from("services")
    .select("id, name, category, duration_minutes")
    .eq("active", true)
    .order("category")
    .order("name");

  if (error) throw new Error(`Gagal memuat layanan: ${error.message}`);
  return (data ?? []) as ServiceOption[];
}

export async function listPublicBookedSlotsRange(first: string, last: string): Promise<PublicBookedSlot[]> {
  const supabase = getSupabasePublicClient();
  const { data, error } = await supabase
    .from("v_public_booked_slots")
    .select("doctor_id, scheduled_at, scheduled_end_at")
    .gte("scheduled_at", dayRange(first).from)
    .lt("scheduled_at", dayRange(last).to);

  if (error) throw new Error(`Gagal memuat slot terisi: ${error.message}`);
  return (data ?? []) as PublicBookedSlot[];
}
