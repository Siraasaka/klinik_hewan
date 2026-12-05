import { getSupabaseServerClient } from "@/lib/supabase/server";

export type PortalVisit = {
  id: string;
  pet_id: string;
  pet_name: string;
  status: string;
  scheduled_at: string | null;
  created_at: string;
  chief_complaint: string | null;
  service_name: string | null;
  doctor_name: string | null;
};

export type PortalInvoice = {
  id: string;
  number: string;
  status: string;
  total: number;
  paid_amount: number;
  pet_name: string | null;
  created_at: string;
};

export type PortalInvoiceItem = {
  id: string;
  description: string;
  label: string | null;
  unit_price: number;
  quantity: number;
  line_total: number;
};

export async function listPortalVisits(): Promise<PortalVisit[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("visits")
    .select("id, pet_id, status, scheduled_at, created_at, chief_complaint, pets(name), services(name), staff:doctor_id(full_name)")
    .order("scheduled_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(`Gagal memuat riwayat kunjungan: ${error.message}`);

  return (data ?? []).map((row) => {
    const pet = Array.isArray(row.pets) ? row.pets[0] : row.pets;
    const service = Array.isArray(row.services) ? row.services[0] : row.services;
    const doctor = Array.isArray(row.staff) ? row.staff[0] : row.staff;
    return {
      id: row.id as string,
      pet_id: row.pet_id as string,
      pet_name: pet?.name ?? "Hewan",
      status: row.status as string,
      scheduled_at: row.scheduled_at as string | null,
      created_at: row.created_at as string,
      chief_complaint: row.chief_complaint as string | null,
      service_name: service?.name ?? null,
      doctor_name: doctor?.full_name ?? null,
    };
  });
}

export type PortalBookingRequest = {
  id: string;
  reference: string;
  scheduled_at: string;
  pet_name: string;
  service_name: string | null;
  doctor_name: string | null;
  status: "pending" | "rejected" | "cancelled";
  decision_note: string | null;
  created_at: string;
};

/** Permintaan booking milik klien yang login (belum/tidak jadi kunjungan). RPC 0060. */
export async function listMyBookingRequests(): Promise<PortalBookingRequest[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase.rpc("my_booking_requests");
  if (error) throw new Error(`Gagal memuat permintaan booking: ${error.message}`);
  return (data ?? []) as PortalBookingRequest[];
}

export type PortalBoardingLog = {
  id: string;
  stay_id: string;
  kind: "note" | "feeding" | "medication" | "vitals" | "photo";
  body: string | null;
  recorded_at: string;
};

export type PortalBoardingStay = {
  id: string;
  pet_name: string;
  pet_species: string;
  kind: "inap" | "penitipan";
  kennel_code: string | null;
  admitted_at: string;
  notes: string | null;
  logs: PortalBoardingLog[];
};

/**
 * Hunian aktif milik klien + catatan hariannya. RLS `boarding_stays_read` /
 * `boarding_logs_read` sudah membatasi ke hewan milik akun yang login, jadi
 * tidak perlu RPC atau migrasi.
 */
export async function listPortalBoarding(): Promise<PortalBoardingStay[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("boarding_stays")
    .select("id, kind, admitted_at, notes, pets(name, species), kennels(code)")
    .eq("status", "active")
    .order("admitted_at", { ascending: false });
  if (error) throw new Error(`Gagal memuat kabar rawat inap: ${error.message}`);

  const rows = data ?? [];
  const ids = rows.map((row) => row.id as string);
  let logs: PortalBoardingLog[] = [];
  if (ids.length > 0) {
    const { data: logRows, error: logError } = await supabase
      .from("boarding_logs")
      .select("id, stay_id, kind, body, recorded_at")
      .in("stay_id", ids)
      .order("recorded_at", { ascending: false })
      .limit(200);
    if (logError) throw new Error(`Gagal memuat catatan harian: ${logError.message}`);
    logs = (logRows ?? []).map((row) => ({
      id: row.id as string,
      stay_id: row.stay_id as string,
      kind: row.kind as PortalBoardingLog["kind"],
      body: (row.body as string | null) ?? null,
      recorded_at: row.recorded_at as string,
    }));
  }

  return rows.map((row) => {
    const pet = Array.isArray(row.pets) ? row.pets[0] : row.pets;
    const kennel = Array.isArray(row.kennels) ? row.kennels[0] : row.kennels;
    return {
      id: row.id as string,
      pet_name: pet?.name ?? "Hewan",
      pet_species: pet?.species ?? "-",
      kind: row.kind as PortalBoardingStay["kind"],
      kennel_code: kennel?.code ?? null,
      admitted_at: row.admitted_at as string,
      notes: (row.notes as string | null) ?? null,
      logs: logs.filter((log) => log.stay_id === row.id),
    };
  });
}

export async function listPortalInvoices(): Promise<PortalInvoice[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_invoice_summary")
    .select("id, number, status, total, paid_amount, pet_name, created_at")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(`Gagal memuat tagihan: ${error.message}`);
  return (data ?? []) as PortalInvoice[];
}

export async function getPortalInvoice(id: string): Promise<PortalInvoice | null> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_invoice_summary")
    .select("id, number, status, total, paid_amount, pet_name, created_at")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Gagal memuat detail tagihan: ${error.message}`);
  return (data as PortalInvoice | null) ?? null;
}

export async function listPortalInvoiceItems(id: string): Promise<PortalInvoiceItem[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("invoice_items")
    .select("id, description, label, unit_price, quantity, line_total")
    .eq("invoice_id", id)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw new Error(`Gagal memuat item tagihan: ${error.message}`);
  return (data ?? []) as PortalInvoiceItem[];
}
