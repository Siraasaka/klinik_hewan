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

export function hasAuthCookie(cookies: Array<{ name: string }>): boolean {
  return cookies.some(
    ({ name }) => name.startsWith("sb-") && name.includes("auth-token"),
  );
}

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

export const getSession = cache(async function getSession(): Promise<SessionContext | null> {
  if (!isSupabaseConfigured()) return null;

  const supabase = await getSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;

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

export async function requireStaff(): Promise<StaffProfile> {
  const session = await getSession();
  if (!session) redirect("/masuk?next=/admin");
  if (!session.staff) redirect("/portal");
  return session.staff;
}

export function landingPath(
  session: SessionContext | null,
  next?: string | null,
): string {
  if (!session) return "/masuk";

  const base = session.staff ? "/admin" : "/portal";
  if (next && (next === base || next.startsWith(`${base}/`))) return next;
  return base;
}

export async function requirePortalOwner(): Promise<SessionContext & { ownerId: string }> {
  const session = await getSession();
  if (!session) redirect("/masuk?next=/portal");
  if (session.staff) redirect("/admin");
  if (!session.ownerId) redirect("/portal/belum-tertaut");
  return { ...session, ownerId: session.ownerId };
}
