import { NextResponse, type NextRequest } from "next/server";
import { signOutSession } from "@/app/actions/auth";

/**
 * Keluar lewat POST form biasa (navigasi penuh browser), bukan server action:
 * redirect server action membuat URL tetap di /admin atau /portal.
 */
export async function POST(request: NextRequest) {
  await signOutSession();
  return NextResponse.redirect(new URL("/masuk", request.url), 303);
}
