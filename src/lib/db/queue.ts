import { getSupabaseServerClient } from "@/lib/supabase/server";
import { isDuplicate, isQueueCollision } from "@/lib/action";
import { addDays, todayWib } from "@/lib/domain/scheduling";
import type { QueueRow } from "@/lib/domain/queue";
import {
  assertTransferAllowed,
  assertTransferCompletion,
  matchesModule,
  transferReason,
  VisitTransferError,
  type ServiceModule,
  type VisitContent,
} from "@/lib/domain/visit-transfer";
import type { VisitStatus } from "@/lib/domain/visit-status";

/**
 * Satu-satunya lapisan akses database untuk antrean.
 * Semua query memakai cookie sesi sehingga RLS staf ikut berlaku.
 */

/** Baris antrean aktif; tanpa `date`, semua tanggal ikut tampil (dipakai kasir). */
export async function listQueueRows(date?: string): Promise<QueueRow[]> {
  const supabase = await getSupabaseServerClient();
  let query = supabase
    .from("v_visit_queue")
    .select(
      "id, queue_number, queue_date, status, priority, chief_complaint, checked_in_at, " +
        "pet_id, service_id, service_name, service_category, " +
        "pet_name, species, client_name, client_phone, doctor_name",
    )
    .order("queue_number");

  if (date) query = query.eq("queue_date", date);

  const { data, error } = await query;

  if (error) throw new Error(`Gagal memuat antrean: ${error.message}`);
  return (data ?? []) as unknown as QueueRow[];
}

/** Kunjungan yang sudah keluar dari antrean aktif, untuk tabel riwayat. */
export type QueueHistoryRow = {
  id: string;
  queue_number: number | null;
  status: string;
  priority: boolean;
  finished_at: string | null;
  cancellation_reason: string | null;
  pet_name: string;
  species: string;
  client_name: string;
  doctor_name: string | null;
};

type HistoryQueryRow = {
  id: string;
  queue_number: number | null;
  status: string;
  priority: boolean;
  finished_at: string | null;
  updated_at: string;
  cancellation_reason: string | null;
  pets: { name: string; species: string; clients: { full_name: string } | null } | null;
  staff: { full_name: string } | null;
};

/** Riwayat antrean hari ini: kunjungan selesai, dibayar, batal, atau tidak datang. */
export async function listQueueHistory(date: string): Promise<QueueHistoryRow[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("visits")
    .select(
      "id, queue_number, status, priority, finished_at, updated_at, cancellation_reason, " +
        "pets(name, species, clients(full_name)), staff:doctor_id(full_name)",
    )
    .eq("queue_date", date)
    .in("status", ["completed", "paid", "cancelled", "no_show"])
    .order("finished_at", { ascending: false, nullsFirst: false });

  if (error) throw new Error(`Gagal memuat riwayat antrean: ${error.message}`);

  return ((data ?? []) as unknown as HistoryQueryRow[]).map((row) => ({
    id: row.id,
    queue_number: row.queue_number,
    status: row.status,
    priority: row.priority,
    finished_at: row.finished_at ?? row.updated_at,
    cancellation_reason: row.cancellation_reason ?? null,
    pet_name: row.pets?.name ?? "—",
    species: row.pets?.species ?? "",
    client_name: row.pets?.clients?.full_name ?? "—",
    doctor_name: row.staff?.full_name ?? null,
  }));
}

/**
 * Jumlah booking hari ini yang belum datang: kunjungan `booked`/`confirmed`
 * dengan jadwal pada tanggal WIB `date`.
 *
 * `scheduled_at` adalah timestamptz (disimpan UTC), sedangkan "hari ini"
 * dihitung dalam WIB — jadi rentangnya dibangun dari tengah malam WIB.
 * Walk-in tidak dihitung karena `scheduled_at`-nya null.
 */
export async function countPendingBookings(date: string): Promise<number> {
  const supabase = await getSupabaseServerClient();

  const { count, error } = await supabase
    .from("visits")
    .select("id", { count: "exact", head: true })
    .in("status", ["booked", "confirmed"])
    .gte("scheduled_at", `${date}T00:00:00+07:00`)
    .lt("scheduled_at", `${addDays(date, 1)}T00:00:00+07:00`);

  if (error) throw new Error(`Gagal memuat booking hari ini: ${error.message}`);
  return count ?? 0;
}

export type NewVisit = {
  pet_id: string;
  client_id: string;
  doctor_id: string | null;
  service_id: string | null;
  source: "internal" | "public" | "walk_in";
  status: string;
  scheduled_at: string | null;
  scheduled_end_at: string | null;
  priority: boolean;
  chief_complaint: string | null;
  notes: string | null;
  queue_date: string | null;
  queue_number: number | null;
  checked_in_at: string | null;
  created_by: string;
};

/** Insert satu kunjungan. Digunakan oleh walk-in dan konfirmasi booking. */
export async function insertVisit(input: NewVisit): Promise<string> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("visits")
    .insert(input)
    .select("id")
    .single();

  if (error) throw error;
  return (data as { id: string }).id;
}

/**
 * Buat kunjungan walk-in dengan nomor antrean berikutnya untuk hari ini.
 *
 * Keputusan: alokasi nomor dilakukan di aplikasi dengan INSERT + retry pada
 * SQLSTATE 23505. Alasan:
 *   1. Konsisten dengan pola booking (createBookingAction sudah pakai retry
 *      pada isDuplicate) — satu pola balapan di seluruh aplikasi.
 *   2. Tabel visits sudah punya indeks unik (queue_date, queue_number), jadi
 *      Postgres yang menjamin keunikan. Aplikasi hanya perlu mengulangi.
 *   3. Tidak perlu fungsi SQL security definer + GRANT execute tambahan.
 *   4. Logika "nomor berikutnya" mudah diuji: max(queue_number) + 1, dan
 *      retry menangani dua staf yang menekan tombol bersamaan.
 */
export async function createWalkInVisit(input: Omit<NewVisit, "queue_number" | "queue_date" | "checked_in_at">): Promise<string> {
  const supabase = await getSupabaseServerClient();
  const queueDate = todayWib();
  const now = new Date().toISOString();

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const { data: maxRow, error: maxError } = await supabase
      .from("visits")
      .select("queue_number")
      .eq("queue_date", queueDate)
      .order("queue_number", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (maxError) throw maxError;
    const next = ((maxRow as { queue_number: number | null } | null)?.queue_number ?? 0) + 1;

    try {
      const { data, error } = await supabase
        .from("visits")
        .insert({
          ...input,
          queue_date: queueDate,
          queue_number: next,
          checked_in_at: now,
        })
        .select("id")
        .single();

      if (error) throw error;
      return (data as { id: string }).id;
    } catch (error) {
      if (isDuplicate(error) && isQueueCollision(error)) continue;
      throw error;
    }
  }

  throw new Error("Gagal mengalokasikan nomor antrean. Coba lagi.");
}

/** Update satu kolom visits. */
export async function updateVisit(id: string, patch: Record<string, unknown>): Promise<void> {
  const supabase = await getSupabaseServerClient();
  const { error } = await supabase.from("visits").update(patch).eq("id", id);
  if (error) throw error;
}

/**
 * Beri nomor antrean pada kunjungan yang sudah ada (mis. booking yang
 * dikonfirmasi lalu datang). Sama seperti createWalkInVisit: max + 1, retry
 * pada 23505, karena indeks unik (queue_date, queue_number) yang menjamin.
 */
export async function assignQueueNumber(visitId: string, queueDate: string): Promise<number> {
  const supabase = await getSupabaseServerClient();

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const { data: maxRow, error: maxError } = await supabase
      .from("visits")
      .select("queue_number")
      .eq("queue_date", queueDate)
      .order("queue_number", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (maxError) throw maxError;
    const next = ((maxRow as { queue_number: number | null } | null)?.queue_number ?? 0) + 1;

    const { error } = await supabase
      .from("visits")
      .update({ queue_date: queueDate, queue_number: next })
      .eq("id", visitId);

    if (!error) return next;
    if (isDuplicate(error) && isQueueCollision(error)) continue;
    throw error;
  }

  throw new Error("Gagal mengalokasikan nomor antrean. Coba lagi.");
}

export type ConfirmedVisitRow = {
  id: string;
  scheduled_at: string | null;
  chief_complaint: string | null;
  priority: boolean;
  pet_id: string;
  client_id: string;
  pet_name: string;
  species: string;
  client_name: string;
  client_phone: string;
  doctor_name: string | null;
  service_id: string | null;
  service_name: string | null;
};

/** Kunjungan berstatus confirmed yang siap di-check-in pada tanggal WIB tertentu. */
export async function listConfirmedVisits(date: string): Promise<ConfirmedVisitRow[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_confirmed_visits")
    .select(
      "id, scheduled_at, chief_complaint, priority, pet_id, client_id, pet_name, " +
        "species, client_name, client_phone, doctor_name, service_id, service_name",
    )
    .gte("scheduled_at", `${date}T00:00:00+07:00`)
    .lt("scheduled_at", `${addDays(date, 1)}T00:00:00+07:00`)
    .order("scheduled_at");

  if (error) throw new Error(`Gagal memuat kunjungan terkonfirmasi: ${error.message}`);
  return (data ?? []) as unknown as ConfirmedVisitRow[];
}

/** Baca satu kunjungan (termasuk status, priority, keluhan). */
export type VisitSummary = {
  id: string;
  status: string;
  priority: boolean;
  doctor_id: string | null;
  pet_id: string;
  client_id: string;
  chief_complaint: string | null;
  service_id: string | null;
  service_category: string | null;
  scheduled_at: string | null;
  transferred_to: string | null;
};

export async function getVisit(id: string): Promise<VisitSummary | null> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("visits")
    .select(
      "id, status, priority, doctor_id, pet_id, client_id, chief_complaint, service_id, " +
        "services(category), scheduled_at, transferred_to",
    )
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(`Gagal memuat kunjungan: ${error.message}`);
  if (!data) return null;
  const row = data as unknown as Record<string, unknown>;
  const service = row.services as { category: string } | { category: string }[] | null;
  return {
    ...(row as unknown as Omit<VisitSummary, "service_category">),
    service_category: (Array.isArray(service) ? service[0] : service)?.category ?? null,
  };
}

/**
 * Isi klinis kunjungan untuk guard pindah modul.
 * Satu count per tabel, dijalankan paralel.
 *
 * Catatan: RLS menyembunyikan rekam medis dari resepsionis; guard juga
 * mensyaratkan status `checked_in`, jadi kunjungan yang sudah ditangani klinis
 * (SOAP/resep) tetap tertolak lewat status.
 */
export async function getVisitContent(visitId: string): Promise<VisitContent> {
  const supabase = await getSupabaseServerClient();
  const count = async (table: "vitals" | "medical_records" | "invoices" | "prescriptions") => {
    const { count: total, error } = await supabase
      .from(table)
      .select("id", { count: "exact", head: true })
      .eq("visit_id", visitId);
    if (error) throw new Error(`Gagal memeriksa isi kunjungan: ${error.message}`);
    return total ?? 0;
  };

  const [vitals, medicalRecords, invoices, prescriptions] = await Promise.all([
    count("vitals"),
    count("medical_records"),
    count("invoices"),
    count("prescriptions"),
  ]);
  return { vitals, medicalRecords, invoices, prescriptions };
}

/** Guard server: bila kunjungan menuju modul ini, ia harus masih mentah. */
export async function assertVisitTransferable(
  visitId: string,
  module: ServiceModule,
): Promise<void> {
  const visit = await getVisit(visitId);
  if (!visit) throw new VisitTransferError("Kunjungan tidak ditemukan.");
  if (!matchesModule(visit.service_category, module)) return;
  if (visit.transferred_to) {
    throw new VisitTransferError("Kunjungan sudah dipindah ke modul lain.");
  }
  assertTransferAllowed(visit.status as VisitStatus, await getVisitContent(visitId));
}

/**
 * Tandai kunjungan sedang dikerjakan modul non-klinis (D6=B). Status tetap
 * `checked_in`; view antrean menyaringnya lewat `transferred_to`.
 */
export async function markTransferredVisit(
  visitId: string,
  module: ServiceModule,
): Promise<{ from: VisitStatus; reason: string } | null> {
  const visit = await getVisit(visitId);
  if (!visit) throw new VisitTransferError("Kunjungan tidak ditemukan.");
  if (!matchesModule(visit.service_category, module)) return null;

  const from = visit.status as VisitStatus;
  assertTransferAllowed(from, await getVisitContent(visitId));

  const reason = transferReason(module);
  await updateVisit(visitId, { transferred_to: module.label });
  return { from, reason };
}

/**
 * Modul selesai: kunjungan masuk jalur Kasir biasa. Hanya kunjungan mentah yang
 * belum punya isi klinis; selain itu null supaya modul tidak menutup paksa.
 */
export async function completeTransferredVisit(
  visitId: string,
  module: ServiceModule,
): Promise<{ from: VisitStatus; reason: string } | null> {
  const visit = await getVisit(visitId);
  if (!visit) throw new VisitTransferError("Kunjungan tidak ditemukan.");
  if (!matchesModule(visit.service_category, module)) return null;

  const from = visit.status as VisitStatus;
  assertTransferCompletion(from);

  const reason = transferReason(module);
  await updateVisit(visitId, {
    status: "awaiting_payment",
    finished_at: new Date().toISOString(),
    transferred_to: null,
  });
  return { from, reason };
}

/** Tambah tanda vital. */
export async function insertVitals(input: {
  visit_id: string;
  pet_id: string;
  temperature_c: number | null;
  heart_rate: number | null;
  respiratory_rate: number | null;
  weight_kg: number | null;
  body_condition_score: number | null;
  mucous_membrane: string | null;
  capillary_refill_time: number | null;
  pain_score: number | null;
  notes: string | null;
  recorded_by: string;
}): Promise<string> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase.from("vitals").insert(input).select("id").single();
  if (error) throw error;
  return (data as { id: string }).id;
}
/** Id kunjungan (dari daftar) yang sudah punya tanda vital. */
export async function listVisitIdsWithVitals(visitIds: readonly string[]): Promise<Set<string>> {
  if (visitIds.length === 0) return new Set();
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase.from("vitals").select("visit_id").in("visit_id", [...visitIds]);
  if (error) throw new Error(`Gagal memuat tanda vital: ${error.message}`);
  return new Set((data ?? []).map((row) => row.visit_id as string));
}
