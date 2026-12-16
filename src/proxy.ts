import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";


const PROTECTED_PREFIXES = ["/admin", "/portal"];
const REFRESH_PREFIXES = ["/masuk", "/booking"];

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;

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

  const refreshOnly =
    !isProtected &&
    REFRESH_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`)) &&
    request.cookies.getAll().some(({ name }) => name.startsWith("sb-") && name.includes("auth-token") && !name.includes("code-verifier"));
  if (!isProtected && !refreshOnly) return NextResponse.next();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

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
