import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Client service role: melewati RLS dan bisa membuat akun Auth.
 * Hanya boleh diimpor dari Server Action ("use server"); key tidak pernah
 * dikirim ke browser karena tidak berawalan NEXT_PUBLIC_.
 */
export function getSupabaseAdminClient(): SupabaseClient | null {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return null;
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
