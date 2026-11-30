import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Next.js 16 mengganti nama `middleware` menjadi `proxy`.
 *
 * Tugas di sini hanya dua, dan HANYA untuk path terlindungi (/admin, /portal):
 *  1. Menyegarkan cookie sesi Supabase.
 *  2. Pemeriksaan optimistis: belum login → /masuk.
 *
 * Path publik (/, /booking, /masuk, /api, aset) dilewati tanpa memanggil
 * Supabase Auth — tidak ada yang perlu dicek di sini, dan halaman publik
 * memanggil `getSession()` sendiri bila butuh sesi.
 *
 * Tujuan setelah login (staf → /admin, klien → /portal) ditentukan oleh
 * halaman /masuk dan layout admin berdasarkan peran masing-masing. Proxy tidak
 * menebak peran supaya akun klien tidak terlempar ke /admin.
 *
 * Otorisasi sesungguhnya tetap di server (RLS + pengecekan peran).
 */

const PROTECTED_PREFIXES = ["/admin", "/portal"];
const REFRESH_PREFIXES = ["/masuk", "/booking"];

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;

  // Link email (verifikasi/undangan/ubah sandi) selalu dibawa ke halaman
  // tombol konfirmasi — juga bila Supabase jatuh ke Site URL (halaman depan),
  // mis. saat email yang belum terverifikasi mendaftar ulang.
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  if (tokenHash && path !== "/auth/konfirmasi") {
    const target = request.nextUrl.clone();
    target.pathname = "/auth/konfirmasi";
    target.search = "";
    target.searchParams.set("token_hash", tokenHash);
    target.searchParams.set("type", request.nextUrl.searchParams.get("type") ?? "email");
    return NextResponse.redirect(target);
  }
  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`),
  );

  // Path publik: lewati Supabase Auth (0 roundtrip), kecuali /masuk dan
  // /booking milik user yang punya cookie sesi — di sana getSession() bisa
  // merotasi refresh token, dan hanya proxy yang bisa menyimpan cookie barunya.
  // Tanpa ini user idle > 1 jam terpaksa login ulang.
  const refreshOnly =
    !isProtected &&
    REFRESH_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`)) &&
    request.cookies.getAll().some(({ name }) => name.startsWith("sb-") && name.includes("auth-token") && !name.includes("code-verifier"));
  if (!isProtected && !refreshOnly) return NextResponse.next();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Tanpa kredensial, biarkan aplikasi berjalan dalam mode demo.
  if (!url || !anonKey) return NextResponse.next();

  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  // Verifikasi lokal dengan JWKS (ES256). getUser() akan menambah satu
  // roundtrip Auth pada setiap navigasi /admin dan /portal.
  const { data } = await supabase.auth.getClaims();

  if (!data?.claims?.sub && !refreshOnly) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/masuk";
    loginUrl.searchParams.set("next", path);
    return NextResponse.redirect(loginUrl);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
