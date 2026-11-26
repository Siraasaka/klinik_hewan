import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "./client";

let publicClient: SupabaseClient | null = null;

/**
 * Client anon tanpa cookie sesi, khusus halaman publik.
 *
 * Sengaja terpisah dari `getSupabaseServerClient()`: pengunjung yang kebetulan
 * login sebagai klien tetap harus dianggap anon oleh RLS, karena policy insert
 * `booking_requests` untuk `authenticated` hanya terbuka bagi staf.
 */
export function getSupabasePublicClient(): SupabaseClient {
  if (!isSupabaseConfigured()) {
    throw new Error(
      "Supabase belum dikonfigurasi. Isi NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY di .env.local.",
    );
  }

  publicClient ??= createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    },
  );

  return publicClient;
}
