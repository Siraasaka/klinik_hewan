import { redirect } from "next/navigation";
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

export function isActiveStaff(staff: Pick<StaffProfile, "active"> | null): staff is StaffProfile {
  return staff?.active === true;
}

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
    .eq("active", true)
    .maybeSingle();

  const { data: ownerUser } = await supabase
    .from("owner_users")
    .select("owner_id")
    .eq("user_id", user.id)
    .maybeSingle();

  return {
    userId: user.id,
    email: user.email ?? null,
    staff: isActiveStaff(staff as StaffProfile | null) ? staff : null,
    ownerId: (ownerUser as { owner_id: string } | null)?.owner_id ?? null,
  };
}

/** Staf wajib ada untuk halaman admin. */
export async function requireStaff(): Promise<StaffProfile> {
  const session = await getSession();
  if (!session) redirect("/masuk?next=/admin");
  // Akun non-staf (klien) diarahkan ke portal, bukan /masuk — mencegah loop
  // redirect dengan proxy yang mengirim user login dari /masuk ke /admin.
  if (!session.staff) redirect("/portal");
  return session.staff;
}

/**
 * Tujuan setelah login berdasarkan peran. Staf → dashboard admin, klien →
 * portal. `next` hanya dipakai bila masih berada di area peran yang sama
 * (mencegah open redirect dan mencegah klien diarahkan ke /admin).
 */
export function landingPath(
  session: SessionContext | null,
  next?: string | null,
): string {
  if (!session) return "/masuk";

  const base = session.staff ? "/admin" : "/portal";
  if (next && (next === base || next.startsWith(`${base}/`))) return next;
  return base;
}
