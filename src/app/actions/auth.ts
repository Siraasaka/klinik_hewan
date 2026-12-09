import { writeAudit } from "@/lib/auth/audit";
import { getSession } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { getSupabaseServerClient } from "@/lib/supabase/server";

/** Dipanggil route POST /auth/keluar. Form keluar: `<form method="post" action="/auth/keluar">`. */
export async function signOutSession() {
  if (!isSupabaseConfigured()) return;
  const session = await getSession();
  const supabase = await getSupabaseServerClient();
  if (session) {
    await writeAudit({
      actorId: session.userId,
      actorRole: session.staff?.role ?? "client",
      action: "auth.logout",
      entityType: "auth",
      entityId: session.userId,
    });
  }
  await supabase.auth.signOut();
}
