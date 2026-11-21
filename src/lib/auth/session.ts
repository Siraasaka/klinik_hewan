import type { StaffRole } from "@/lib/nav";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export type StaffProfile = {
  id: string;
  full_name: string;
  role: StaffRole;
  title: string | null;
  active: boolean;
};

export type SessionContext = {
  userId: string;
  email: string | null;
  staff: StaffProfile | null;
  ownerId: string | null;
};

/**
 * Sesi saat ini. `null` berarti belum login ATAU Supabase belum dikonfigurasi —
 * pemanggil membedakannya lewat `isSupabaseConfigured()`.
 */
export async function getSession(): Promise<SessionContext | null> {
  if (!isSupabaseConfigured()) return null;

  const supabase = await getSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: staff } = await supabase
    .from("staff")
    .select("id, full_name, role, title, active")
    .eq("id", user.id)
    .maybeSingle();

  const { data: ownerUser } = await supabase
    .from("owner_users")
    .select("owner_id")
    .eq("user_id", user.id)
    .maybeSingle();

  return {
    userId: user.id,
    email: user.email ?? null,
    staff: (staff as StaffProfile | null) ?? null,
    ownerId: (ownerUser as { owner_id: string } | null)?.owner_id ?? null,
  };
}

/** Staf wajib ada untuk halaman admin. */
export async function requireStaff(): Promise<StaffProfile> {
  const session = await getSession();
  if (!session?.staff) throw new Error("Akses ditolak: akun ini bukan staf klinik.");
  return session.staff;
}
