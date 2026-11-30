import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Tujuan tautan email Supabase dengan `?code=` (PKCE, template bawaan).
 *
 * Tautan `?token_hash=` (template kustom) tidak sampai ke sini: proxy
 * mengalihkannya ke /auth/konfirmasi, tempat verifikasi terjadi lewat tombol.
 *
 * Penukaran `code` hanya berhasil di browser yang sama tempat daftar/minta reset
 * (butuh cookie verifier). Email sudah dikonfirmasi Supabase sebelum redirect ke
 * sini, jadi kalau penukaran gagal (beda browser) cukup minta pengguna masuk.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const isRecovery = url.searchParams.get("next") === "/masuk/sandi-baru";

  const supabase = await getSupabaseServerClient();
  const ok = code ? !(await supabase.auth.exchangeCodeForSession(code)).error : false;

  const target = url.clone();
  target.search = "";
  if (isRecovery) {
    target.pathname = ok ? "/masuk/sandi-baru" : "/masuk";
    if (!ok) target.searchParams.set("pesan", "reset-gagal");
  } else {
    if (ok) await supabase.auth.signOut();
    target.pathname = "/masuk";
    const failed = url.searchParams.get("error") || !code;
    target.searchParams.set("pesan", failed ? "verifikasi-gagal" : "terverifikasi");
  }
  return NextResponse.redirect(target);
}
