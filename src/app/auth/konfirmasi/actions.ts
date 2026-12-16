"use server";

import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { getSupabaseServerClient } from "@/lib/supabase/server";

const TYPES: readonly EmailOtpType[] = ["email", "signup", "invite", "recovery", "magiclink", "email_change"];

export async function confirmEmailAction(formData: FormData): Promise<void> {
  const tokenHash = String(formData.get("token_hash") ?? "");
  const rawType = String(formData.get("type") ?? "");
  const type = (TYPES as readonly string[]).includes(rawType) ? (rawType as EmailOtpType) : "email";

  const supabase = await getSupabaseServerClient();
  const ok = Boolean(tokenHash) && !(await supabase.auth.verifyOtp({ token_hash: tokenHash, type })).error;

  if (type === "invite") redirect(ok ? "/masuk/sandi-baru?undangan=1" : "/masuk?pesan=undangan-gagal");
  if (type === "recovery") redirect(ok ? "/masuk/sandi-baru" : "/masuk?pesan=reset-gagal");
  if (ok) await supabase.auth.signOut();
  redirect(`/masuk?pesan=${ok ? "terverifikasi" : "verifikasi-gagal"}`);
}
