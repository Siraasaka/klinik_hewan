import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { CartRefType } from "@/lib/domain/cart";
import { todayWib } from "@/lib/domain/scheduling";


export type CartItemRow = {
  id: string;
  visit_id: string;
  description: string;
  label: string | null;
  unit_price: number;
  quantity: number;
  ref_type: CartRefType;
  ref_id: string | null;
  sort_order: number;
};

export type CartCatalogItem = {
  key: string;
  name: string;
  price: number;
  refType: CartRefType;
  refId: string;
  stock: number | null;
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
    .select("id, visit_id, description, label, unit_price, quantity, ref_type, ref_id, sort_order")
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
  label: string | null;
  created_by: string;
}): Promise<string> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("visit_cart_items")
    .insert({
      visit_id: input.visit_id,
      description: input.description,
      unit_price: input.unit_price,
      quantity: input.quantity,
      ref_type: input.ref_type,
      ref_id: input.ref_id,
      label: input.label,
      created_by: input.created_by,
    })
    .select("id")
    .single();

  if (error) throw new Error(`Gagal menambah item keranjang: ${error.message}`);
  return (data as { id: string }).id;
}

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
    .select("id, visit_id, description, label, unit_price, quantity, ref_type, ref_id, sort_order")
    .maybeSingle();

  if (error) throw new Error(`Gagal menghapus item keranjang: ${error.message}`);
  return (data as CartItemRow | null) ?? null;
}

export async function updateCartItem(
  id: string,
  visitId: string,
  input: { unit_price: number; quantity: number },
): Promise<CartItemRow | null> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("visit_cart_items")
    .update(input)
    .eq("id", id)
    .eq("visit_id", visitId)
    .select("id, visit_id, description, label, unit_price, quantity, ref_type, ref_id, sort_order")
    .maybeSingle();

  if (error) throw new Error(`Gagal mengubah item keranjang: ${error.message}`);
  return (data as CartItemRow | null) ?? null;
}

export async function listCartCatalog(): Promise<CartCatalog> {
  const supabase = await getSupabaseServerClient();
  const today = todayWib();

  const [services, prices, drugs, drugStock, vaccines] = await Promise.all([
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
    supabase.from("drugs").select("id, name, unit, sell_price").eq("active", true).order("name"),
    supabase.from("v_drug_stock").select("id, stock"),
    supabase.from("vaccine_programs").select("id, name").eq("active", true).order("name"),
  ]);

  const failed = [services, prices, drugs, drugStock, vaccines].find((result) => result.error);
  if (failed?.error) throw new Error(`Gagal memuat katalog: ${failed.error.message}`);

  const priceByService = new Map<string, number>();
  for (const row of prices.data ?? []) {
    const valid = row.valid_to === null || (row.valid_to as string) >= today;
    if (valid && !priceByService.has(row.service_id)) {
      priceByService.set(row.service_id, row.price as number);
    }
  }

  const stockByDrug = new Map<string, number>();
  for (const row of drugStock.data ?? []) {
    stockByDrug.set(row.id as string, (row.stock as number | null) ?? 0);
  }

  return {
    services: (services.data ?? []).map((row) => ({
      key: `service:${row.id}`,
      name: row.name as string,
      price: priceByService.get(row.id) ?? 0,
      refType: "service" as const,
      refId: row.id as string,
      stock: null,
    })),
    drugs: (drugs.data ?? []).map((row) => ({
      key: `drug:${row.id}`,
      name: `${row.name} (${row.unit})`,
      price: (row.sell_price as number | null) ?? 0,
      refType: "drug" as const,
      refId: row.id as string,
      stock: stockByDrug.get(row.id as string) ?? 0,
    })),
    vaccines: (vaccines.data ?? []).map((row) => ({
      key: `vaccine:${row.id}`,
      name: row.name as string,
      price: 0,
      refType: "vaccine" as const,
      refId: row.id as string,
      stock: null,
    })),
  };
}
