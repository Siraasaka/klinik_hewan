import { getSupabaseServerClient } from "@/lib/supabase/server";
import { dayRange } from "@/lib/domain/scheduling";

/**
 * Satu-satunya lapisan akses database untuk kasir.
 * Semua query memakai cookie sesi sehingga RLS staf ikut berlaku.
 */

export type InvoiceSummaryRow = {
  id: string;
  number: string;
  status: string;
  visit_id: string | null;
  owner_id: string;
  pet_id: string | null;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  paid_amount: number;
  notes: string | null;
  issued_at: string | null;
  created_at: string;
  owner_name: string;
  owner_phone: string;
  pet_name: string | null;
  species: string | null;
  queue_number: number | null;
  queue_date: string | null;
  visit_status: string | null;
};

export type InvoiceItemRow = {
  id: string;
  invoice_id: string;
  description: string;
  unit_price: number;
  quantity: number;
  discount: number;
  line_total: number;
  ref_type: string | null;
  ref_id: string | null;
  sort_order: number;
};

export type PaymentRow = {
  id: string;
  invoice_id: string;
  amount: number;
  method: string;
  provider: string;
  status: string;
  paid_at: string | null;
  notes: string | null;
  created_at: string;
};

export type CreatedInvoice = {
  invoice_id: string;
  number: string;
  item_count: number;
  subtotal: number;
  total: number;
};

export type RecordedPayment = {
  payment_id: string;
  invoice_id: string;
  status: string;
  paid_amount: number;
  total: number;
  visit_marked_paid: boolean;
};

const INVOICE_COLUMNS =
  "id, number, status, visit_id, owner_id, pet_id, subtotal, discount, tax, total, " +
  "paid_amount, notes, issued_at, created_at, owner_name, owner_phone, pet_name, " +
  "species, queue_number, queue_date, visit_status";

/** Daftar invoice, opsional dibatasi tanggal pembuatan (WIB). */
export async function listInvoiceSummaries(date?: string): Promise<InvoiceSummaryRow[]> {
  const supabase = await getSupabaseServerClient();
  let query = supabase
    .from("v_invoice_summary")
    .select(INVOICE_COLUMNS)
    .order("created_at", { ascending: false })
    .limit(100);

  if (date) {
    const { from, to } = dayRange(date);
    query = query.gte("created_at", from).lt("created_at", to);
  }

  const { data, error } = await query;
  if (error) throw new Error(`Gagal memuat invoice: ${error.message}`);
  return (data ?? []) as unknown as InvoiceSummaryRow[];
}

/** Satu invoice dari view ringkasan. */
export async function getInvoiceSummary(id: string): Promise<InvoiceSummaryRow | null> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_invoice_summary")
    .select(INVOICE_COLUMNS)
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(`Gagal memuat invoice: ${error.message}`);
  return (data as InvoiceSummaryRow | null) ?? null;
}

/** Invoice aktif (bukan void) untuk satu kunjungan. */
export async function getActiveInvoiceByVisit(visitId: string): Promise<InvoiceSummaryRow | null> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_invoice_summary")
    .select(INVOICE_COLUMNS)
    .eq("visit_id", visitId)
    .neq("status", "void")
    .maybeSingle();

  if (error) throw new Error(`Gagal memuat invoice kunjungan: ${error.message}`);
  return (data as InvoiceSummaryRow | null) ?? null;
}

/** Item invoice, urut sesuai tampilan. */
export async function listInvoiceItems(invoiceId: string): Promise<InvoiceItemRow[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("invoice_items")
    .select(
      "id, invoice_id, description, unit_price, quantity, discount, line_total, " +
        "ref_type, ref_id, sort_order",
    )
    .eq("invoice_id", invoiceId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) throw new Error(`Gagal memuat item invoice: ${error.message}`);
  return (data ?? []) as unknown as InvoiceItemRow[];
}

export async function getInvoiceItem(id: string): Promise<InvoiceItemRow | null> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("invoice_items")
    .select(
      "id, invoice_id, description, unit_price, quantity, discount, line_total, " +
        "ref_type, ref_id, sort_order",
    )
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(`Gagal memuat item invoice: ${error.message}`);
  return (data as InvoiceItemRow | null) ?? null;
}

/** Pembayaran confirmed/pending/failed untuk satu invoice. */
export async function listPayments(invoiceId: string): Promise<PaymentRow[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("payments")
    .select("id, invoice_id, amount, method, provider, status, paid_at, notes, created_at")
    .eq("invoice_id", invoiceId)
    .order("created_at", { ascending: true });

  if (error) throw new Error(`Gagal memuat pembayaran: ${error.message}`);
  return (data ?? []) as unknown as PaymentRow[];
}

/** Buat invoice dari kunjungan lewat RPC atomik. */
export async function createInvoiceFromVisit(visitId: string): Promise<CreatedInvoice> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase.rpc("create_invoice_from_visit", {
    p_visit_id: visitId,
  });

  if (error) throw new Error(error.message);
  return data as CreatedInvoice;
}

/** Tambah item manual. Total invoice disinkronkan trigger DB. */
export async function insertInvoiceItem(input: {
  invoice_id: string;
  description: string;
  unit_price: number;
  quantity: number;
  sort_order: number;
}): Promise<string> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("invoice_items")
    .insert({ ...input, ref_type: "manual" })
    .select("id")
    .single();

  if (error) throw error;
  return (data as { id: string }).id;
}

/** Ubah harga/jumlah item sebelum ada pembayaran. */
export async function updateInvoiceItem(
  id: string,
  patch: { unit_price: number; quantity: number },
): Promise<void> {
  const supabase = await getSupabaseServerClient();
  const { error } = await supabase.from("invoice_items").update(patch).eq("id", id);
  if (error) throw error;
}

export async function deleteInvoiceItem(id: string): Promise<void> {
  const supabase = await getSupabaseServerClient();
  const { error } = await supabase.from("invoice_items").delete().eq("id", id);
  if (error) throw error;
}

/** Catat pembayaran confirmed lewat RPC atomik. */
export async function recordInvoicePayment(input: {
  invoice_id: string;
  amount: number;
  method: string;
  notes: string | null;
  idempotency_key: string;
}): Promise<RecordedPayment> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase.rpc("record_invoice_payment", {
    p_invoice_id: input.invoice_id,
    p_amount: input.amount,
    p_method: input.method,
    p_notes: input.notes,
    p_idempotency_key: input.idempotency_key,
  });

  if (error) throw new Error(error.message);
  return data as RecordedPayment;
}

export type ClinicSettingsRow = {
  name: string;
  tagline: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  receipt_footer: string | null;
  tax_percent: number;
};

export async function getClinicSettings(): Promise<ClinicSettingsRow | null> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("clinic_settings")
    .select("name, tagline, address, phone, email, receipt_footer, tax_percent")
    .eq("id", 1)
    .maybeSingle();

  if (error) throw new Error(`Gagal memuat pengaturan klinik: ${error.message}`);
  return (data as ClinicSettingsRow | null) ?? null;
}
