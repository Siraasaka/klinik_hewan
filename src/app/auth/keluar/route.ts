import { NextResponse, type NextRequest } from "next/server";
import { signOutSession } from "@/app/actions/auth";

export async function POST(request: NextRequest) {
  await signOutSession();
  return NextResponse.redirect(new URL("/masuk", request.url), 303);
}
