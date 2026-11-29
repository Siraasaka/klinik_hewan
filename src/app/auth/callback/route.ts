import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Tujuan tautan email Supabase (verifikasi daftar & lupa sandi).
 *
 * - `?code=` (PKCE, template bawaan): tukar jadi sesi. Hanya berhasil di
 *   browser yang sama tempat daftar/minta reset karena butuh cookie verifier.
 * - `?token_hash=&type=` (template kustom): verifikasi langsung, lintas perangkat.
 *
 * Pada verifikasi daftar, email sudah dikonfirmasi Supabase sebelum redirect ke
 * sini, jadi kalau penukaran gagal (beda browser) cukup minta pengguna masuk.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const isRecovery = url.searchParams.get("next") === "/masuk/sandi-baru" || type === "recovery";
  // Undangan pegawai: akun belum punya sandi → langsung ke halaman buat sandi.
  const isInvite = type === "invite";

  const supabase = await getSupabaseServerClient();
  let ok = false;
  if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  } else if (tokenHash && type) {
    ok = !(await supabase.auth.verifyOtp({ token_hash: tokenHash, type })).error;
  }

  const target = url.clone();
  target.search = "";
  if (isInvite) {
    target.pathname = ok ? "/masuk/sandi-baru" : "/masuk";
    target.searchParams.set(ok ? "undangan" : "pesan", ok ? "1" : "undangan-gagal");
  } else if (isRecovery) {
    target.pathname = ok ? "/masuk/sandi-baru" : "/masuk";
    if (!ok) target.searchParams.set("pesan", "reset-gagal");
  } else {
    // Verifikasi daftar: keluar dulu supaya pengguna masuk sendiri dengan sandinya.
    if (ok) await supabase.auth.signOut();
    target.pathname = "/masuk";
    const failed = url.searchParams.get("error") || (!code && !tokenHash);
    target.searchParams.set("pesan", failed ? "verifikasi-gagal" : "terverifikasi");
  }
  return NextResponse.redirect(target);
}
