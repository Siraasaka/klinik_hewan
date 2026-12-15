import { serviceColors } from "@/lib/domain/agenda";
import type { ServiceCategory } from "@/lib/domain/service";
import type { VisitStatus } from "@/lib/domain/visit-status";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export type AgendaRow = {
  id: string;
  status: VisitStatus;
  priority: boolean;
  agenda_date: string;
  agenda_at: string;
  pet_name: string;
  species: string;
  client_name: string;
  doctor_name: string | null;
  service_name: string | null;
  service_category: ServiceCategory | null;
  inpatient: boolean;
};

/** Kunjungan dari `from` s/d `to` (inklusif, tanggal WIB), urut jam. */
export async function listAgenda(from: string, to: string): Promise<AgendaRow[]> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_agenda")
    .select(
      "id, status, priority, agenda_date, agenda_at, pet_name, species, client_name, " +
        "doctor_name, service_name, service_category, inpatient",
    )
    .gte("agenda_date", from)
    .lte("agenda_date", to)
    .order("agenda_at");
  if (error) throw new Error(`Gagal memuat agenda: ${error.message}`);
  return (data ?? []) as unknown as AgendaRow[];
}

export async function getServiceColors(): Promise<Record<ServiceCategory, string>> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase.from("clinic_settings").select("service_colors").eq("id", 1).maybeSingle();
  if (error) throw new Error(`Gagal memuat warna layanan: ${error.message}`);
  return serviceColors(data?.service_colors);
}

export async function saveServiceColors(colors: Record<ServiceCategory, string>): Promise<void> {
  const supabase = await getSupabaseServerClient();
  const { error } = await supabase.from("clinic_settings").update({ service_colors: colors }).eq("id", 1);
  if (error) throw error;
}
