import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { CartRefType } from "@/lib/domain/cart";
import { todayWib } from "@/lib/domain/scheduling";

/**
 * Akses database keranjang pasien. Keranjang hanya diisi selama kunjungan
 * ditangani; isinya disalin ke invoice oleh `create_invoice_from_visit` (0081).
 */

export type CartItemRow = {
  id: string;
  visit_id: string;
  description: string;
  unit_price: number;
  quantity: number;
  ref_type: CartRefType;
  ref_id: string | null;
  sort_order: number;
};

export type CartCatalogItem = {
  /** `${ref_type}:${id}` — nilai <option> di form. */
  key: string;
  name: string;
  price: number;
  refType: CartRefType;
  refId: string;
};

export type CartCatalog = {
  services: CartCatalogItem[];
  drugs: CartCatalogItem[];
  vaccines: CartCatalogItem[];
};

export async function listVisitCart(visitId: string): Promise<CartItemRow[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("visit_cart_items")
    .select("id, visit_id, description, unit_price, quantity, ref_type, ref_id, sort_order")
    .eq("visit_id", visitId)
    .order("sort_order")
    .order("created_at")
    .order("id");

  if (error) throw new Error(`Gagal memuat keranjang: ${error.message}`);
  return (data ?? []) as CartItemRow[];
}

export async function insertCartItem(input: {
  visit_id: string;
  description: string;
  unit_price: number;
  quantity: number;
  ref_type: CartRefType;
  ref_id: string | null;
  created_by: string;
}): Promise<string> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("visit_cart_items")
    .insert(input)
    .select("id")
    .single();

  if (error) throw new Error(`Gagal menambah item keranjang: ${error.message}`);
  return (data as { id: string }).id;
}

/** Hapus item; mengembalikan null bila item bukan milik kunjungan itu. */
export async function deleteCartItem(
  id: string,
  visitId: string,
): Promise<CartItemRow | null> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("visit_cart_items")
    .delete()
    .eq("id", id)
    .eq("visit_id", visitId)
    .select("id, visit_id, description, unit_price, quantity, ref_type, ref_id, sort_order")
    .maybeSingle();

  if (error) throw new Error(`Gagal menghapus item keranjang: ${error.message}`);
  return (data as CartItemRow | null) ?? null;
}

/**
 * Katalog item keranjang: layanan (harga berlaku), obat aktif (harga batch
 * terbaru), dan program vaksin (harga 0). Produk belum punya tabel sendiri.
 */
export async function listCartCatalog(): Promise<CartCatalog> {
  const supabase = await getSupabaseServerClient();
  const today = todayWib();

  const [services, prices, drugs, batches, vaccines] = await Promise.all([
    supabase
      .from("services")
      .select("id, name, category")
      .eq("active", true)
      .order("category")
      .order("name"),
    supabase
      .from("service_prices")
      .select("service_id, price, valid_from, valid_to")
      .lte("valid_from", today)
      .order("valid_from", { ascending: false }),
    supabase.from("drugs").select("id, name, unit").eq("active", true).order("name"),
    supabase
      .from("drug_batches")
      .select("drug_id, unit_cost, received_at")
      .order("received_at", { ascending: false }),
    supabase.from("vaccine_programs").select("id, name").eq("active", true).order("name"),
  ]);

  const failed = [services, prices, drugs, batches, vaccines].find((result) => result.error);
  if (failed?.error) throw new Error(`Gagal memuat katalog: ${failed.error.message}`);

  const priceByService = new Map<string, number>();
  for (const row of prices.data ?? []) {
    const valid = row.valid_to === null || (row.valid_to as string) >= today;
    if (valid && !priceByService.has(row.service_id)) {
      priceByService.set(row.service_id, row.price as number);
    }
  }

  const priceByDrug = new Map<string, number>();
  for (const row of batches.data ?? []) {
    if (!priceByDrug.has(row.drug_id)) priceByDrug.set(row.drug_id, row.unit_cost as number);
  }

  return {
    services: (services.data ?? []).map((row) => ({
      key: `service:${row.id}`,
      name: row.name as string,
      price: priceByService.get(row.id) ?? 0,
      refType: "service" as const,
      refId: row.id as string,
    })),
    drugs: (drugs.data ?? []).map((row) => ({
      key: `drug:${row.id}`,
      name: `${row.name} (${row.unit})`,
      price: priceByDrug.get(row.id) ?? 0,
      refType: "drug" as const,
      refId: row.id as string,
    })),
    vaccines: (vaccines.data ?? []).map((row) => ({
      key: `vaccine:${row.id}`,
      name: row.name as string,
      price: 0,
      refType: "vaccine" as const,
      refId: row.id as string,
    })),
  };
}
