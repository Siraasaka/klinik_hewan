import type { PriceRow, ServiceCategory, ServiceInput } from "@/lib/domain/service";
import { todayWib } from "@/lib/domain/scheduling";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export type ServiceWithPrices = ServiceInput & {
  id: string;
  category: ServiceCategory;
  active: boolean;
  prices: PriceRow[];
};

export async function listServicesWithPrices(): Promise<ServiceWithPrices[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("services")
    .select("id, code, name, category, duration_minutes, description, active, prices:service_prices(id, price, valid_from, valid_to)")
    .order("active", { ascending: false })
    .order("name")
    .order("valid_from", { referencedTable: "service_prices", ascending: false });
  if (error) throw new Error(`Gagal memuat layanan: ${error.message}`);
  return (data ?? []).map((row) => ({
    ...row,
    description: row.description ?? "",
    prices: (row.prices ?? []).map((p) => ({ ...p, price: Number(p.price) })),
  })) as ServiceWithPrices[];
}

export type VisitServiceOption = {
  id: string;
  name: string;
  price: number | null;
};

export async function listActiveVisitServices(): Promise<VisitServiceOption[]> {
  const today = todayWib();
  return (await listServicesWithPrices())
    .filter((service) => service.active)
    .map((service) => ({
      id: service.id,
      name: service.name,
      price:
        service.prices.find(
          (p) => p.valid_from <= today && (p.valid_to === null || p.valid_to >= today),
        )?.price ?? null,
    }));
}

export async function getServiceWithPrices(id: string): Promise<ServiceWithPrices | null> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("services")
    .select("id, code, name, category, duration_minutes, description, active, prices:service_prices(id, price, valid_from, valid_to)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Gagal memuat layanan: ${error.message}`);
  if (!data) return null;
  return {
    ...data,
    description: data.description ?? "",
    prices: (data.prices ?? []).map((p) => ({ ...p, price: Number(p.price) })),
  } as ServiceWithPrices;
}

export async function insertService(input: ServiceInput): Promise<{ id: string }> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("services")
    .insert({ ...input, description: input.description || null })
    .select("id")
    .single();
  if (error) throw error;
  return data;
}

export async function updateService(id: string, patch: Partial<ServiceInput> & { active?: boolean }): Promise<void> {
  const supabase = await getSupabaseServerClient();
  const body = "description" in patch ? { ...patch, description: patch.description || null } : patch;
  const { error } = await supabase.from("services").update(body).eq("id", id);
  if (error) throw error;
}

export async function deleteService(id: string): Promise<void> {
  const supabase = await getSupabaseServerClient();
  const { error } = await supabase.from("services").delete().eq("id", id);
  if (error) throw error;
}

export async function updatePriceRow(id: string, patch: { price?: number; valid_to?: string }): Promise<void> {
  const supabase = await getSupabaseServerClient();
  const { error } = await supabase.from("service_prices").update(patch).eq("id", id);
  if (error) throw error;
}

export async function insertPriceRow(serviceId: string, price: number, validFrom: string): Promise<void> {
  const supabase = await getSupabaseServerClient();
  const { error } = await supabase
    .from("service_prices")
    .insert({ service_id: serviceId, price, valid_from: validFrom });
  if (error) throw error;
}

export type TemplateRow = { key: string; title: string; body: string; active: boolean };

export async function listNotificationTemplates(): Promise<TemplateRow[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("notification_templates")
    .select("key, title, body, active")
    .order("title");
  if (error) throw new Error(`Gagal memuat template: ${error.message}`);
  return data ?? [];
}

export async function updateNotificationTemplate(
  key: string,
  patch: { title: string; body: string; active: boolean },
): Promise<TemplateRow | null> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("notification_templates")
    .update(patch)
    .eq("key", key)
    .select("key, title, body, active")
    .maybeSingle();
  if (error) throw error;
  return data;
}
