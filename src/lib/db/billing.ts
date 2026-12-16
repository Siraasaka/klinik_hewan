import { getSupabaseServerClient } from "@/lib/supabase/server";
import { dayRange } from "@/lib/domain/scheduling";
import { sanitizeSearch } from "@/lib/domain/billing";
import { assertRevenueAmount, assertRevenueReportDate, sumRevenue } from "@/lib/domain/revenue-report";

/**
 * Satu-satunya lapisan akses database untuk kasir.
 * Semua query memakai cookie sesi sehingga RLS staf ikut berlaku.
 */

export type InvoiceSummaryRow = {
  id: string;
  number: string;
  status: string;
  visit_id: string | null;
  client_id: string;
  pet_id: string | null;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  paid_amount: number;
  notes: string | null;
  issued_at: string | null;
  created_at: string;
  updated_at: string;
  client_name: string;
  client_phone: string;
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
  label: string | null;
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

export type CreatedManualInvoice = {
  invoice_id: string;
  number: string;
};

export type SellableDrug = {
  id: string;
  name: string;
  form: string;
  strength: string | null;
  unit: string;
  stock: number;
};

export type RecordedPayment = {
  payment_id: string;
  invoice_id: string;
  status: string;
  paid_amount: number;
  total: number;
  visit_marked_paid: boolean;
};

export type RevenuePaymentRow = {
  payment_id: string;
  invoice_id: string;
  invoice_number: string;
  amount: number;
  method: string;
  paid_at: string;
  service_id: string | null;
  doctor_id: string | null;
  drugs: Array<{ name: string; quantity: number }>;
};

export type RevenueReport = {
  from: string;
  to: string;
  payments: RevenuePaymentRow[];
  total: number;
};

export type RevenueReportOptions = {
  from: string;
  to: string;
  serviceId?: string;
  doctorId?: string;
};

const INVOICE_COLUMNS =
  "id, number, status, visit_id, client_id, pet_id, subtotal, discount, tax, total, " +
  "paid_amount, notes, issued_at, created_at, updated_at, client_name, client_phone, " +
  "pet_name, species, queue_number, queue_date, visit_status";

export type InvoiceQuery = {
  /** Batasi ke rentang pembuatan (WIB); `to` eksklusif. */
  range?: { from: string; to: string };
  /** Hanya status ini, mis. daftar tagihan belum lunas. */
  statuses?: readonly string[];
  /** Cari di seluruh arsip: nomor invoice, hewan, klien, HP, nomor antrean. */
  search?: string;
  /** Default 100 invoice terbaru. */
  limit?: number;
};

/** Daftar invoice dari view ringkasan, terbaru dulu. */
export async function listInvoiceSummaries(
  query: InvoiceQuery = {},
): Promise<InvoiceSummaryRow[]> {
  const supabase = await getSupabaseServerClient();
  let builder = supabase
    .from("v_invoice_summary")
    .select(INVOICE_COLUMNS)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(query.limit ?? 100);

  if (query.range) {
    builder = builder.gte("created_at", query.range.from).lt("created_at", query.range.to);
  }
  if (query.statuses) {
    builder = builder.in("status", [...query.statuses]);
  }
  if (query.search !== undefined) {
    const needle = sanitizeSearch(query.search);
    if (!needle) return [];
    const clauses = ["number", "pet_name", "client_name", "client_phone"].map(
      (column) => `${column}.ilike.%${needle}%`,
    );
    // queue_number bertipe integer — ilike tidak bisa, jadi cocokkan persis.
    if (/^\d+$/.test(needle)) clauses.push(`queue_number.eq.${Number(needle)}`);
    builder = builder.or(clauses.join(",")).neq("status", "void");
  }

  const { data, error } = await builder;
  if (error) throw new Error(`Gagal memuat invoice: ${error.message}`);
  return (data ?? []) as unknown as InvoiceSummaryRow[];
}

/** Kunjungan aktif yang sudah punya invoice non-void — untuk menyaring "siap ditagih". */
export async function listInvoicedVisitIds(visitIds: readonly string[]): Promise<Set<string>> {
  if (visitIds.length === 0) return new Set();

  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_invoice_summary")
    .select("visit_id")
    .in("visit_id", [...visitIds])
    .neq("status", "void");

  if (error) throw new Error(`Gagal memuat invoice kunjungan: ${error.message}`);
  return new Set(
    (data ?? [])
      .map((row) => row.visit_id)
      .filter((id): id is string => Boolean(id)),
  );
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
      "id, invoice_id, description, label, unit_price, quantity, discount, line_total, " +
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
      "id, invoice_id, description, label, unit_price, quantity, discount, line_total, " +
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

/** Pendapatan hanya dari pembayaran confirmed yang masuk pada rentang WIB. */
export async function getRevenueReport(options: RevenueReportOptions): Promise<RevenueReport> {
  assertRevenueReportDate(options.from);
  assertRevenueReportDate(options.to);
  if (options.from > options.to) throw new Error("Rentang tanggal laporan tidak valid.");
  const supabase = await getSupabaseServerClient();
  const { from } = dayRange(options.from);
  const { to } = dayRange(options.to);
  const { data: payments, error } = await supabase
    .from("payments")
    .select("id, invoice_id, amount, method, paid_at")
    .eq("status", "confirmed")
    .gte("paid_at", from)
    .lt("paid_at", to)
    .order("paid_at", { ascending: false });

  if (error) throw new Error(`Gagal memuat laporan pendapatan: ${error.message}`);
  const rows = (payments ?? []) as Array<{
    id: string;
    invoice_id: string;
    amount: number;
    method: string;
    paid_at: string | null;
  }>;
  const invoiceIds = [...new Set(rows.map((row) => row.invoice_id))];
  if (invoiceIds.length === 0) return { from: options.from, to: options.to, payments: [], total: 0 };

  const { data: invoices, error: invoiceError } = await supabase
    .from("invoices")
    .select("id, number, visit_id, visits(service_id, doctor_id), invoice_items(description, quantity, ref_type)")
    .in("id", invoiceIds);
  if (invoiceError) throw new Error(`Gagal memuat invoice laporan: ${invoiceError.message}`);
  const invoiceRows = (invoices ?? []) as unknown as Array<{
    id: string;
    number: string;
    visits: Array<{ service_id: string | null; doctor_id: string | null }> | null;
    invoice_items: Array<{ description: string; quantity: number; ref_type: string | null }> | null;
  }>;
  const invoiceMap = new Map(invoiceRows.map((invoice) => [
    invoice.id,
    {
      number: invoice.number,
      visit: invoice.visits?.[0] ?? null,
      // Resep dan penjualan obat manual sama-sama dihitung sebagai pemakaian obat.
      drugs: (invoice.invoice_items ?? [])
        .filter((item) => item.ref_type === "prescription_item" || item.ref_type === "drug")
        .map((item) => ({
          name: item.description.replace(/^Obat:\s*/i, ""),
          quantity: item.quantity,
        })),
    },
  ]));
  const result = rows.map((row) => {
    if (!row.paid_at) throw new Error("Tanggal pembayaran tidak valid.");
    const invoice = invoiceMap.get(row.invoice_id);
    return {
      payment_id: row.id,
      invoice_id: row.invoice_id,
      invoice_number: invoice?.number ?? "Invoice tidak ditemukan",
      service_id: invoice?.visit?.service_id ?? null,
      doctor_id: invoice?.visit?.doctor_id ?? null,
      amount: assertRevenueAmount(row.amount),
      method: row.method,
      paid_at: row.paid_at,
      drugs: invoice?.drugs ?? [],
    };
  }).filter((row) => (!options.serviceId || row.service_id === options.serviceId) && (!options.doctorId || row.doctor_id === options.doctorId));
  return { from: options.from, to: options.to, payments: result, total: sumRevenue(result.map((row) => row.amount)) };
}

export async function listRevenueFilters(): Promise<{ services: Array<{ id: string; name: string }>; doctors: Array<{ id: string; full_name: string }> }> {
  const supabase = await getSupabaseServerClient();
  const [{ data: services, error: serviceError }, { data: doctors, error: doctorError }] = await Promise.all([
    supabase.from("services").select("id, name").eq("active", true).order("name"),
    supabase.from("staff").select("id, full_name").eq("active", true).eq("role", "vet").order("full_name"),
  ]);
  if (serviceError || doctorError) throw new Error("Gagal memuat filter laporan.");
  return { services: (services ?? []) as Array<{ id: string; name: string }>, doctors: (doctors ?? []) as Array<{ id: string; full_name: string }> };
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

/** Buat invoice manual tanpa kunjungan; item ditambahkan di halaman rincian. */
export async function createManualInvoice(petId: string): Promise<CreatedManualInvoice> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase.rpc("create_manual_invoice", {
    p_pet_id: petId,
  });
  if (error) throw new Error(error.message);
  return data as CreatedManualInvoice;
}

/** Obat aktif dengan stok belum kedaluwarsa (khusus kasir, lewat RPC). */
export async function listSellableDrugs(): Promise<SellableDrug[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase.rpc("list_sellable_drugs");
  if (error) throw new Error(error.message);
  return (data ?? []) as SellableDrug[];
}

/** Jual obat dari invoice: RPC memotong stok FEFO + menulis audit. */
export async function sellDrugForInvoice(input: {
  invoice_id: string;
  drug_id: string;
  quantity: number;
  unit_price: number;
}): Promise<string> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase.rpc("sell_drug_for_invoice", {
    p_invoice_id: input.invoice_id,
    p_drug_id: input.drug_id,
    p_quantity: input.quantity,
    p_unit_price: input.unit_price,
  });
  if (error) throw new Error(error.message);
  return (data as { item_id: string }).item_id;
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

/** Hapus item; RPC mengembalikan stok item obat ke batch asal. */
export async function removeInvoiceItem(itemId: string): Promise<string> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase.rpc("remove_invoice_item", {
    p_item_id: itemId,
  });
  if (error) throw new Error(error.message);
  return data as string;
}

/** Ganti nama tampilan item (semua staf aktif, sebelum pembayaran pertama). */
export async function renameInvoiceItem(itemId: string, label: string | null): Promise<string> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase.rpc("rename_invoice_item", {
    p_item_id: itemId,
    p_label: label,
  });
  if (error) throw new Error(error.message);
  return data as string;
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

/** Batalkan invoice yang belum menerima pembayaran. */
export async function voidInvoice(id: string): Promise<boolean> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("invoices")
    .update({ status: "void" })
    .eq("id", id)
    .eq("paid_amount", 0)
    .neq("status", "void")
    .select("id");
  if (error) throw error;
  return (data ?? []).length > 0;
}

export type ClinicSettingsRow = {
  name: string;
  tagline: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  receipt_footer: string | null;
  payment_instructions: string | null;
  tax_percent: number;
};

export async function getClinicSettings(): Promise<ClinicSettingsRow | null> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("clinic_settings")
    .select("name, tagline, address, phone, email, receipt_footer, payment_instructions, tax_percent")
    .eq("id", 1)
    .maybeSingle();

  if (error) throw new Error(`Gagal memuat pengaturan klinik: ${error.message}`);
  return (data as ClinicSettingsRow | null) ?? null;
}

/** Instruksi pembayaran di invoice; kosong = tidak ditampilkan. */
export async function savePaymentInstructions(value: string | null): Promise<void> {
  const supabase = await getSupabaseServerClient();
  const { error } = await supabase.from("clinic_settings").update({ payment_instructions: value }).eq("id", 1);
  if (error) throw error;
}
