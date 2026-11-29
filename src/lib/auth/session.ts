import { cache } from "react";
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
 * Apakah request membawa cookie sesi Supabase. Dipakai halaman publik untuk
 * melewati panggilan Auth bagi pengunjung anonim (mayoritas).
 */
export function hasAuthCookie(cookies: Array<{ name: string }>): boolean {
  return cookies.some(
    ({ name }) => name.startsWith("sb-") && name.includes("auth-token"),
  );
}

/** Gabungkan hasil user, staf, dan tautan klien menjadi satu sesi. */
export function buildSession(
  user: { id: string; email?: string },
  staff: StaffProfile | null,
  ownerLink: { client_id: string } | null,
): SessionContext {
  return {
    userId: user.id,
    email: user.email ?? null,
    staff: isActiveStaff(staff) ? staff : null,
    ownerId: ownerLink?.client_id ?? null,
  };
}

/**
 * Sesi saat ini. `null` berarti belum login ATAU Supabase belum dikonfigurasi —
 * pemanggil membedakannya lewat `isSupabaseConfigured()`.
 *
 * Di-`cache()` per permintaan: layout admin + halaman yang memanggil
 * `requireStaff()` berbagi satu hasil (dulu 2–3 sesi penuh per render).
 */
export const getSession = cache(async function getSession(): Promise<SessionContext | null> {
  if (!isSupabaseConfigured()) return null;

  const supabase = await getSupabaseServerClient();
  // getClaims memverifikasi JWT secara lokal dengan JWKS (proyek memakai ES256),
  // sedangkan getUser selalu memanggil Auth server. Sesi yang hampir kedaluwarsa
  // tetap disegarkan — proxy yang menyimpan cookie barunya.
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;

  // Satu batch paralel. staff dan client_users tidak punya FK bersama (keduanya
  // hanya menunjuk auth.users), jadi PostgREST tidak bisa menggabungkannya jadi
  // satu request tanpa view/RPC baru — itu bagian dari migrasi (butuh konfirmasi).
  const [{ data: staff }, { data: ownerUser }] = await Promise.all([
    supabase
      .from("staff")
      .select("id, full_name, role, title, active")
      .eq("id", claims.sub)
      .eq("active", true)
      .maybeSingle(),
    supabase
      .from("client_users")
      .select("client_id")
      .eq("user_id", claims.sub)
      .maybeSingle(),
  ]);

  return buildSession(
    { id: claims.sub, email: typeof claims.email === "string" ? claims.email : undefined },
    staff as StaffProfile | null,
    ownerUser as { client_id: string } | null,
  );
});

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

/** Halaman portal: wajib akun klien yang sudah tertaut ke data klien. */
export async function requirePortalOwner(): Promise<SessionContext & { ownerId: string }> {
  const session = await getSession();
  if (!session) redirect("/masuk?next=/portal");
  if (session.staff) redirect("/admin");
  // Jangan kirim ke /masuk: /masuk mengembalikan user login ke /portal → loop
  // (layar berkedip). Akun belum tertaut dapat halaman penjelasan sendiri.
  if (!session.ownerId) redirect("/portal/belum-tertaut");
  return { ...session, ownerId: session.ownerId };
}
