import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { AdjustStockInput, MinStockInput, ReceiveStockInput } from "@/lib/domain/inventory";

/**
 * Satu-satunya lapisan akses database untuk inventori.
 *
 * Stok tidak pernah di-UPDATE. Penerimaan dan penyesuaian memakai RPC yang
 * menulis `stock_movements`; pembacaan memakai view hasil hitung ledger.
 */

export type DrugStockRow = {
  id: string;
  name: string;
  form: string;
  strength: string | null;
  unit: string;
  min_stock: number;
  stock: number;
  is_low: boolean;
};

export type DrugOption = {
  id: string;
  name: string;
  form: string;
  strength: string | null;
  unit: string;
  min_stock: number;
};

export type BatchStockRow = {
  batch_id: string;
  drug_id: string;
  drug_name: string;
  unit: string;
  batch_number: string | null;
  expiry_date: string;
  quantity_received: number;
  remaining: number;
};

export type MovementRow = {
  id: string;
  drug_id: string;
  batch_id: string;
  drug_name: string;
  batch_number: string | null;
  type: "in" | "out" | "return" | "expired" | "disposal" | "adjustment";
  quantity: number;
  adjustment_sign: number | null;
  reason: string | null;
  created_at: string;
  actor_name: string | null;
};

type DrugNameRow = { id: string; name: string; unit: string };

/** Stok total per obat aktif (hanya batch belum kedaluwarsa). */
export async function listDrugStock(): Promise<DrugStockRow[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_drug_stock")
    .select("id, name, form, strength, unit, min_stock, stock, is_low")
    .order("name", { ascending: true });

  if (error) throw new Error(`Gagal memuat stok obat: ${error.message}`);
  return (data ?? []) as unknown as DrugStockRow[];
}

/** Pilihan obat aktif untuk form penerimaan stok. */
export async function listDrugOptions(): Promise<DrugOption[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("drugs")
    .select("id, name, form, strength, unit, min_stock")
    .eq("active", true)
    .order("name", { ascending: true });

  if (error) throw new Error(`Gagal memuat daftar obat: ${error.message}`);
  return (data ?? []) as unknown as DrugOption[];
}

/** Semua batch yang masih punya sisa, termasuk yang sudah kedaluwarsa. */
export async function listBatches(): Promise<BatchStockRow[]> {
  const supabase = await getSupabaseServerClient();
  const [batches, drugs] = await Promise.all([
    supabase
      .from("v_batch_remaining")
      .select("batch_id, drug_id, batch_number, expiry_date, quantity_received, remaining")
      .gt("remaining", 0)
      .order("expiry_date", { ascending: true }),
    supabase.from("drugs").select("id, name, unit").order("name", { ascending: true }),
  ]);

  if (batches.error) throw new Error(`Gagal memuat batch: ${batches.error.message}`);
  if (drugs.error) throw new Error(`Gagal memuat obat: ${drugs.error.message}`);

  const drugById = new Map(
    ((drugs.data ?? []) as unknown as DrugNameRow[]).map((drug) => [drug.id, drug]),
  );

  return ((batches.data ?? []) as unknown as Omit<BatchStockRow, "drug_name" | "unit">[]).map(
    (batch) => {
      const drug = drugById.get(batch.drug_id);
      return {
        ...batch,
        drug_name: drug?.name ?? "Obat tidak dikenal",
        unit: drug?.unit ?? "pcs",
      };
    },
  );
}

/** Batch yang kedaluwarsa dalam 60 hari ke depan (view sudah memfilter). */
export async function listExpiringBatches(): Promise<BatchStockRow[]> {
  const supabase = await getSupabaseServerClient();
  const [expiring, drugs] = await Promise.all([
    supabase
      .from("v_expiring_batches")
      .select("batch_id, drug_id, batch_number, expiry_date, quantity_received, remaining, drug_name")
      .order("expiry_date", { ascending: true }),
    supabase.from("drugs").select("id, unit"),
  ]);

  if (expiring.error) throw new Error(`Gagal memuat batch hampir kedaluwarsa: ${expiring.error.message}`);
  if (drugs.error) throw new Error(`Gagal memuat satuan obat: ${drugs.error.message}`);
  const unitById = new Map(
    ((drugs.data ?? []) as unknown as { id: string; unit: string }[]).map((drug) => [
      drug.id,
      drug.unit,
    ]),
  );

  return ((expiring.data ?? []) as unknown as Omit<BatchStockRow, "unit">[]).map((batch) => ({
    ...batch,
    unit: unitById.get(batch.drug_id) ?? "pcs",
  }));
}

type RawMovementRow = {
  id: string;
  drug_id: string;
  batch_id: string;
  type: MovementRow["type"];
  quantity: number;
  adjustment_sign: number | null;
  reason: string | null;
  created_at: string;
  drugs: { name: string } | { name: string }[] | null;
  drug_batches: { batch_number: string | null } | { batch_number: string | null }[] | null;
  staff: { full_name: string } | { full_name: string }[] | null;
};

function firstRelation<T>(value: T | T[] | null): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

/** Pergerakan stok terbaru untuk jejak audit di halaman farmasi. */
export async function listRecentMovements(limit = 40): Promise<MovementRow[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("stock_movements")
    .select(
      "id, drug_id, batch_id, type, quantity, adjustment_sign, reason, created_at, " +
        "drugs(name), drug_batches(batch_number), staff:staff!stock_movements_created_by_fkey(full_name)",
    )
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw new Error(`Gagal memuat pergerakan stok: ${error.message}`);

  return ((data ?? []) as unknown as RawMovementRow[]).map((row) => ({
    id: row.id,
    drug_id: row.drug_id,
    batch_id: row.batch_id,
    drug_name: firstRelation(row.drugs)?.name ?? "Obat tidak dikenal",
    batch_number: firstRelation(row.drug_batches)?.batch_number ?? null,
    type: row.type,
    quantity: row.quantity,
    adjustment_sign: row.adjustment_sign,
    reason: row.reason,
    created_at: row.created_at,
    actor_name: firstRelation(row.staff)?.full_name ?? null,
  }));
}

/** Terima stok: RPC membuat batch + pergerakan `in` secara atomik. */
export async function receiveDrugBatch(
  input: ReceiveStockInput,
): Promise<{ batch_id: string; drug_id: string; quantity: number }> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase.rpc("receive_drug_batch", {
    p_drug_id: input.drug_id,
    p_batch_number: input.batch_number,
    p_expiry_date: input.expiry_date,
    p_quantity: input.quantity,
    p_unit_cost: input.unit_cost,
    p_supplier: input.supplier,
  });

  if (error) throw new Error(error.message);
  return data as { batch_id: string; drug_id: string; quantity: number };
}

/** Penyesuaian stok: RPC menulis pergerakan `adjustment` dengan tanda arah. */
export async function adjustBatchStock(
  input: AdjustStockInput,
): Promise<{ movement_id: string; batch_id: string; remaining: number }> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase.rpc("adjust_stock", {
    p_batch_id: input.batch_id,
    p_quantity: input.quantity,
    p_direction: input.direction,
    p_reason: input.reason,
  });

  if (error) throw new Error(error.message);
  return data as { movement_id: string; batch_id: string; remaining: number };
}

/** Ubah batas minimum stok. Hanya mengubah master obat, bukan ledger. */
export async function updateDrugMinStock(input: MinStockInput): Promise<void> {
  const supabase = await getSupabaseServerClient();
  const { error } = await supabase
    .from("drugs")
    .update({ min_stock: input.min_stock })
    .eq("id", input.drug_id);

  if (error) throw new Error(`Gagal menyimpan batas minimum: ${error.message}`);
}

/** Batas minimum saat ini, untuk audit sebelum perubahan. */
export async function getDrugMinStock(drugId: string): Promise<number | null> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("drugs")
    .select("min_stock")
    .eq("id", drugId)
    .maybeSingle();

  if (error) throw new Error(`Gagal memuat batas minimum: ${error.message}`);
  return (data as { min_stock: number } | null)?.min_stock ?? null;
}

/** Nama obat + sisa batch, untuk pesan audit dan konfirmasi. */
export async function getBatchSummary(batchId: string): Promise<{
  batch_id: string;
  drug_id: string;
  drug_name: string;
  batch_number: string | null;
  remaining: number;
} | null> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_batch_remaining")
    .select("batch_id, drug_id, batch_number, remaining")
    .eq("batch_id", batchId)
    .maybeSingle();

  if (error) throw new Error(`Gagal memuat batch: ${error.message}`);
  if (!data) return null;

  const batch = data as unknown as {
    batch_id: string;
    drug_id: string;
    batch_number: string | null;
    remaining: number;
  };
  const { data: drug } = await supabase
    .from("drugs")
    .select("name")
    .eq("id", batch.drug_id)
    .maybeSingle();

  return {
    ...batch,
    drug_name: (drug as { name: string } | null)?.name ?? "Obat tidak dikenal",
  };
}
