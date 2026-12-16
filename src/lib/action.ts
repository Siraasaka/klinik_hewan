import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { getSession, type StaffProfile } from "@/lib/auth/session";
import type { StaffRole } from "@/lib/nav";
import { isSupabaseConfigured } from "@/lib/supabase/client";


export type FormState = {
  ok: boolean;
  message?: string;
  errors?: Record<string, string[]>;
};

export function fieldErrors(error: z.ZodError): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key !== "string") continue;
    (result[key] ??= []).push(issue.message);
  }
  return result;
}

export function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export function fail(path: string, state: FormState): FormState {
  revalidatePath(path);
  return state;
}

export type GuardResult = { staff: StaffProfile } | { error: FormState };

export async function guardStaff(
  roles: StaffRole[],
  path: string,
): Promise<GuardResult> {
  if (!isSupabaseConfigured()) {
    return {
      error: fail(path, {
        ok: false,
        message: "Supabase belum dikonfigurasi. Data tidak disimpan.",
      }),
    };
  }

  const session = await getSession();
  if (!session?.staff) {
    return {
      error: fail(path, {
        ok: false,
        message: "Sesi staf tidak ditemukan. Silakan masuk ulang.",
      }),
    };
  }

  if (!roles.includes(session.staff.role)) {
    return {
      error: fail(path, { ok: false, message: "Peran Anda tidak boleh melakukan aksi ini." }),
    };
  }

  return { staff: session.staff };
}

export function isDuplicate(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error &&
    (error as { code?: string }).code === "23505";
}

export function isQueueCollision(error: unknown): boolean {
  return typeof error === "object" && error !== null && "message" in error &&
    String((error as { message?: unknown }).message).includes("visits_queue_unique");
}
