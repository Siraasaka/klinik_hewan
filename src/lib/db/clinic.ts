import { cacheLife, cacheTag } from "next/cache";
import type { ClinicProfile } from "@/lib/domain/clinic-profile";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { getSupabasePublicClient } from "@/lib/supabase/public";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const CLINIC_PROFILE_TAG = "clinic-profile";

const COLUMNS =
  "name, tagline, address, maps_url, phone, whatsapp, email, receipt_footer, opening_hours, socials, logo_url, landing_photo_url, favicon_url, app_icon_url";

function toProfile(row: Record<string, unknown>): ClinicProfile {
  const s = (key: string) => (typeof row[key] === "string" ? (row[key] as string) : "");
  const n = (key: string) => (typeof row[key] === "string" && row[key] ? (row[key] as string) : null);
  return {
    name: s("name"),
    tagline: s("tagline"),
    address: s("address"),
    maps_url: s("maps_url"),
    phone: s("phone"),
    whatsapp: s("whatsapp"),
    email: s("email"),
    receipt_footer: s("receipt_footer"),
    opening_hours: Array.isArray(row.opening_hours) ? (row.opening_hours as ClinicProfile["opening_hours"]) : [],
    socials: Array.isArray(row.socials) ? (row.socials as ClinicProfile["socials"]) : [],
    logo_url: n("logo_url"),
    landing_photo_url: n("landing_photo_url"),
    favicon_url: n("favicon_url"),
    app_icon_url: n("app_icon_url"),
  };
}

/** Untuk Pengaturan (staf, lewat RLS). */
export async function getClinicProfile(): Promise<ClinicProfile> {
  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase.from("clinic_settings").select(COLUMNS).eq("id", 1).maybeSingle();
  if (error) throw new Error(`Gagal memuat profil klinik: ${error.message}`);
  return toProfile(data ?? {});
}

export async function saveClinicProfile(profile: ClinicProfile): Promise<void> {
  const supabase = await getSupabaseServerClient();
  const { error } = await supabase
    .from("clinic_settings")
    .update({
      ...profile,
      tagline: profile.tagline || null,
      address: profile.address || null,
      maps_url: profile.maps_url || null,
      phone: profile.phone || null,
      whatsapp: profile.whatsapp || null,
      email: profile.email || null,
      receipt_footer: profile.receipt_footer || null,
    })
    .eq("id", 1);
  if (error) throw error;
}

/**
 * Untuk landing (anon). Di-cache dan disegarkan oleh updateTag saat
 * Pengaturan disimpan; null = DB belum siap, landing pakai isi bawaan.
 */
export async function getPublicClinic(): Promise<ClinicProfile | null> {
  "use cache";
  cacheTag(CLINIC_PROFILE_TAG);
  cacheLife("hours");
  if (!isSupabaseConfigured()) return null;
  const { data, error } = await getSupabasePublicClient().from("v_public_clinic").select("*").maybeSingle();
  if (error || !data) return null;
  return toProfile(data);
}
