"use server";

import { redirect } from "next/navigation";
import { writeAudit } from "@/lib/auth/audit";
import { getSession } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export async function signOut() {
  if (isSupabaseConfigured()) {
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
  redirect("/masuk");
}
