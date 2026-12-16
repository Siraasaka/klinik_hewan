import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";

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
