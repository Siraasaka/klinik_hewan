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
  owner_name: string;
  phone: string;
  complaint: string | null;
  status: BookingStatus;
  visit_id: string | null;
  decision_note: string | null;
  decided_at: string | null;
  created_at: string;
};

export type NewBookingRequest = {
  reference: string;
  doctor_id: string;
  service_id: string | null;
  scheduled_at: string;
  scheduled_end_at: string;
  pet_name: string;
  species: string;
  owner_name: string;
  phone: string;
  complaint: string | null;
};

const COLUMNS =
  "id, reference, doctor_id, service_id, scheduled_at, scheduled_end_at, pet_name, " +
  "species, owner_name, phone, complaint, status, visit_id, decision_note, decided_at, created_at";

/**
 * Anon hanya boleh menambah baris berstatus pending (policy RLS). Tanpa
 * `.select()` karena anon memang tidak punya izin membaca kembali.
 */
export async function insertBookingRequest(input: NewBookingRequest): Promise<void> {
  const supabase = getSupabasePublicClient();
  const { error } = await supabase
    .from("booking_requests")
    .insert({ ...input, status: "pending" });

  if (error) throw error;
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

/** Satu permintaan booking (untuk konfirmasi yang membuat kunjungan). */
export async function getBookingRequest(id: string): Promise<BookingRequestRow | null> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("booking_requests")
    .select(COLUMNS)
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(`Gagal memuat permintaan booking: ${error.message}`);
  return (data as BookingRequestRow | null) ?? null;
}

/**
 * Tandai booking sebagai dikonfirmasi DAN buat kunjungan terkait dalam satu
 * langkah. Kunjungan dibuat dulu (status 'confirmed', source 'public') lalu
 * booking diupdate dengan visit_id. Urutan ini penting: indeks unik
 * visits_doctor_slot_unique dan booking_requests_slot_unique sama-sama
 * melindungi (doctor_id, scheduled_at). Bila diupdate dulu, baris booking
 * masih menghuni slot dan insert visits akan gagal 23505.
 */
export async function confirmBookingWithVisit(
  bookingId: string,
  staffId: string,
  note: string | null,
  visit: {
    pet_id: string;
    owner_id: string;
    service_id: string | null;
    notes: string | null;
  },
): Promise<{ booking: BookingRequestRow; visitId: string }> {
  const supabase = await getSupabaseServerClient();

  const booking = await getBookingRequest(bookingId);
  if (!booking) throw new Error("Permintaan booking tidak ditemukan.");
  if (booking.status !== "pending") throw new Error("Permintaan sudah diputuskan.");

  const { data: visitRow, error: visitError } = await supabase
    .from("visits")
    .insert({
      pet_id: visit.pet_id,
      owner_id: visit.owner_id,
      doctor_id: booking.doctor_id,
      service_id: visit.service_id,
      status: "confirmed",
      source: "public",
      scheduled_at: booking.scheduled_at,
      scheduled_end_at: booking.scheduled_end_at,
      priority: false,
      chief_complaint: booking.complaint,
      notes: visit.notes,
      created_by: staffId,
    })
    .select("id")
    .single();

  if (visitError) throw visitError;
  const visitId = (visitRow as { id: string }).id;

  const { data, error } = await supabase
    .from("booking_requests")
    .update({
      status: "confirmed",
      visit_id: visitId,
      decided_by: staffId,
      decided_at: new Date().toISOString(),
      decision_note: note,
    })
    .eq("id", bookingId)
    .eq("status", "pending")
    .select(COLUMNS)
    .single();

  if (error) throw error;
  return { booking: data as unknown as BookingRequestRow, visitId };
}
