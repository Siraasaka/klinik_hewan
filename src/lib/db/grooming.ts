import { getSupabaseServerClient } from "@/lib/supabase/server";
import {
  GroomingError,
  type GroomingBookingInput,
  type GroomingStatus,
} from "@/lib/domain/grooming";
import { todayWib } from "@/lib/domain/scheduling";

export type GroomingService = { id: string; name: string; price: number | null };
export type GroomerOption = { id: string; full_name: string; role: string };

export type GroomingBooking = {
  id: string;
  pet_id: string;
  pet_name: string;
  service_name: string | null;
  groomer_name: string | null;
  scheduled_at: string;
  status: GroomingStatus;
  notes: string | null;
  price: number;
};

/** Relasi many-to-one bisa dikembalikan PostgREST sebagai objek atau array. */
function one<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

/** Harga layanan yang berlaku hari ini (valid_from ≤ hari ini ≤ valid_to). */
function currentPriceFilter(today: string) {
  return `valid_to.is.null,valid_to.gte.${today}`;
}

export async function listGroomingServices(): Promise<GroomingService[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("services")
    .select("id, name")
    .eq("category", "grooming")
    .eq("active", true)
    .order("name");
  if (error) throw new Error(`Gagal memuat layanan grooming: ${error.message}`);

  const services = (data ?? []) as { id: string; name: string }[];
  if (services.length === 0) return [];

  const today = todayWib();
  const { data: prices, error: priceError } = await supabase
    .from("service_prices")
    .select("service_id, price, valid_from")
    .in("service_id", services.map((service) => service.id))
    .lte("valid_from", today)
    .or(currentPriceFilter(today))
    .order("valid_from", { ascending: false });
  if (priceError) throw new Error(`Gagal memuat tarif grooming: ${priceError.message}`);

  const latest = new Map<string, number>();
  for (const row of prices ?? []) {
    if (!latest.has(row.service_id as string)) latest.set(row.service_id as string, Number(row.price));
  }

  return services.map((service) => ({
    id: service.id,
    name: service.name,
    price: latest.get(service.id) ?? null,
  }));
}

/** Staf aktif lewat view direktori — staff_read_self tidak membuka baris rekan. */
export async function listGroomerOptions(): Promise<GroomerOption[]> {
  const { data, error } = await (await getSupabaseServerClient())
    .from("v_staff_directory")
    .select("id, full_name, role")
    .order("full_name");
  if (error) throw new Error(`Gagal memuat groomer: ${error.message}`);
  return (data ?? []) as GroomerOption[];
}

export async function listGroomingBookings(limit = 100): Promise<GroomingBooking[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("grooming_bookings")
    .select("id, pet_id, groomer_id, scheduled_at, status, notes, price, pets(name), services(name)")
    .order("scheduled_at", { ascending: true })
    .limit(limit);
  if (error) throw new Error(`Gagal memuat jadwal grooming: ${error.message}`);

  const rows = data ?? [];
  const groomerIds = [
    ...new Set(rows.map((row) => row.groomer_id as string | null).filter((id): id is string => !!id)),
  ];
  const groomerNames = new Map<string, string>();
  if (groomerIds.length > 0) {
    const { data: staff } = await supabase
      .from("v_staff_directory")
      .select("id, full_name")
      .in("id", groomerIds);
    for (const row of staff ?? []) groomerNames.set(row.id as string, row.full_name as string);
  }

  return rows.map((row) => {
    const pet = one(row.pets as { name: string } | { name: string }[] | null);
    const service = one(row.services as { name: string } | { name: string }[] | null);
    const groomerId = (row.groomer_id as string | null) ?? null;
    return {
      id: row.id as string,
      pet_id: row.pet_id as string,
      pet_name: pet?.name ?? "-",
      service_name: service?.name ?? null,
      groomer_name: groomerId ? (groomerNames.get(groomerId) ?? null) : null,
      scheduled_at: row.scheduled_at as string,
      status: row.status as GroomingStatus,
      notes: (row.notes as string | null) ?? null,
      price: Number(row.price ?? 0),
    };
  });
}

/** Validasi layanan grooming aktif lalu ambil tarif berlakunya. */
async function resolveServicePrice(serviceId: string): Promise<number> {
  const supabase = await getSupabaseServerClient();
  const { data: service, error } = await supabase
    .from("services")
    .select("category, active")
    .eq("id", serviceId)
    .maybeSingle();
  if (error) throw error;
  if (!service || !service.active || service.category !== "grooming") {
    throw new GroomingError("Layanan grooming tidak ditemukan atau tidak aktif.");
  }

  const today = todayWib();
  const { data: price, error: priceError } = await supabase
    .from("service_prices")
    .select("price")
    .eq("service_id", serviceId)
    .lte("valid_from", today)
    .or(currentPriceFilter(today))
    .order("valid_from", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (priceError) throw priceError;
  return Number(price?.price ?? 0);
}

export async function insertGroomingBooking(
  input: GroomingBookingInput,
  createdBy: string,
  visitId: string | null = null,
) {
  const supabase = await getSupabaseServerClient();
  const servicePrice = input.service_id ? await resolveServicePrice(input.service_id) : 0;
  const { data, error } = await supabase
    .from("grooming_bookings")
    .insert({
      pet_id: input.pet_id,
      service_id: input.service_id,
      groomer_id: input.groomer_id,
      scheduled_at: input.scheduled_at,
      price: input.price ?? servicePrice,
      notes: input.notes || null,
      visit_id: visitId,
      created_by: createdBy,
    })
    .select("id, pet_id, status, scheduled_at, price")
    .single();
  if (error) throw error;
  return data as { id: string; pet_id: string; status: string; scheduled_at: string; price: number };
}

export async function getGroomingStatus(
  id: string,
): Promise<{ status: GroomingStatus; visit_id: string | null } | null> {
  const { data, error } = await (await getSupabaseServerClient())
    .from("grooming_bookings")
    .select("status, visit_id")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data
    ? { status: data.status as GroomingStatus, visit_id: (data.visit_id as string | null) ?? null }
    : null;
}

/** Update optimistis: hanya berhasil bila status masih `from`. */
export async function transitionGroomingBooking(
  id: string,
  from: GroomingStatus,
  to: GroomingStatus,
) {
  const { data, error } = await (await getSupabaseServerClient())
    .from("grooming_bookings")
    .update({ status: to })
    .eq("id", id)
    .eq("status", from)
    .select("id, status, visit_id")
    .maybeSingle();
  if (error) throw error;
  return data as { id: string; status: string; visit_id: string | null } | null;
}
