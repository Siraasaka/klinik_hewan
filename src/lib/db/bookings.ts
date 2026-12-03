import { getSupabasePublicClient } from "@/lib/supabase/public";
import { getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Akses database permintaan booking.
 *
 * Insert memakai client anon tanpa cookie (pengunjung publik). Daftar dan
 * keputusan memakai client sesi sehingga RLS staf berlaku.
 */

export type BookingStatus = "pending" | "confirmed" | "rejected" | "cancelled";

export type BookingRequestRow = {
  id: string;
  reference: string;
  doctor_id: string;
  service_id: string | null;
  scheduled_at: string;
  scheduled_end_at: string;
  pet_name: string;
  species: string;
  client_name: string;
  phone: string;
  email: string;
  complaint: string | null;
  status: BookingStatus;
  visit_id: string | null;
  decision_note: string | null;
  decided_at: string | null;
  created_at: string;
};

export type NewBookingRequest = {
  doctor_id: string;
  service_id: string | null;
  scheduled_at: string;
  scheduled_end_at: string;
  pet_name: string;
  species: string;
  client_name: string;
  phone: string;
  email: string;
  complaint: string | null;
};

const COLUMNS =
  "id, reference, doctor_id, service_id, scheduled_at, scheduled_end_at, pet_name, " +
  "species, client_name, phone, email, complaint, status, visit_id, decision_note, decided_at, created_at";

/**
 * Satu-satunya jalur insert booking publik. Anon tidak punya INSERT langsung
 * pada tabel; RPC ini memvalidasi jadwal, jam libur, jendela 60 hari, dan
 * limiter di dalam satu transaksi. `useSession` mengirim JWT klien supaya RPC
 * mengisi `client_id` dari auth.uid() (D5 hibrida).
 */
export async function createBookingRequest(
  input: NewBookingRequest,
  ipDigest: string,
  useSession = false,
): Promise<string> {
  const supabase = useSession
    ? await getSupabaseServerClient()
    : getSupabasePublicClient();
  const { data, error } = await supabase.rpc("create_booking", {
    p_doctor_id: input.doctor_id,
    p_service_id: input.service_id,
    p_scheduled_at: input.scheduled_at,
    p_pet_name: input.pet_name,
    p_species: input.species,
    p_client_name: input.client_name,
    p_phone: input.phone,
    p_email: input.email,
    p_complaint: input.complaint,
    p_ip_digest: ipDigest,
  });

  if (error) throw error;
  return (data as { reference: string }).reference;
}

export async function listBookingRequests(limit = 100): Promise<BookingRequestRow[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("booking_requests")
    .select(COLUMNS)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw new Error(`Gagal memuat permintaan booking: ${error.message}`);
  return (data ?? []) as unknown as BookingRequestRow[];
}

/**
 * Putuskan satu permintaan yang masih pending. Filter `status = 'pending'`
 * membuat dua resepsionis yang menekan tombol bersamaan tidak saling menimpa:
 * yang kalah mendapat nol baris dan pesan jelas.
 */
export async function decideBookingRequest(
  id: string,
  status: Exclude<BookingStatus, "pending">,
  staffId: string,
  note: string | null,
): Promise<BookingRequestRow> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("booking_requests")
    .update({
      status,
      decided_by: staffId,
      decided_at: new Date().toISOString(),
      decision_note: note,
    })
    .eq("id", id)
    .eq("status", "pending")
    .select(COLUMNS)
    .maybeSingle();

  if (error) throw error;
  if (!data) throw new Error("Permintaan sudah diputuskan atau tidak ditemukan.");
  return data as unknown as BookingRequestRow;
}

/**
 * Konfirmasi booking + pembuatan kunjungan dalam SATU transaksi database.
 *
 * Dulu urutannya insert owner → pet → visit → update booking dari aplikasi.
 * Bila langkah terakhir gagal (dua resepsionis menekan bersamaan), visit yatim
 * tertinggal dan mengunci slot dokter selamanya.
 */
export async function confirmBooking(
  bookingId: string,
  note: string | null,
): Promise<{ visitId: string; ownerId: string; petId: string }> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase.rpc("confirm_booking", {
    p_booking_id: bookingId,
    p_note: note,
  });

  if (error) throw error;
  const result = data as { visit_id: string; client_id: string; pet_id: string };
  return { visitId: result.visit_id, ownerId: result.client_id, petId: result.pet_id };
}
