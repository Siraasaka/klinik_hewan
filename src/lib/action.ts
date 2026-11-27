import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { getSession, type StaffProfile } from "@/lib/auth/session";
import type { StaffRole } from "@/lib/nav";
import { isSupabaseConfigured } from "@/lib/supabase/client";

/**
 * Helper bersama untuk Server Action.
 *
 * Semua aksi CRUD mengikuti urutan yang sama:
 * guard peran → validasi zod → tulis database → audit → revalidatePath → redirect.
 * File ini satu-satunya tempat urutan itu dijabarkan.
 */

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

/** Baca satu nilai teks dari form; nilai non-string dianggap kosong. */
export function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

/**
 * Kembalikan state error sambil menandai halaman untuk direvalidasi.
 *
 * Next 16 masih bisa melempar invariant cookie di mode dev jika Server Action
 * mengembalikan state tanpa revalidasi: respons action tetap berada di fase
 * `action`, sehingga render ulang halaman memanggil `cookies()` pada objek
 * yang tidak sinkron. Revalidasi memaksa respons melewati fase `render`.
 */
export function fail(path: string, state: FormState): FormState {
  revalidatePath(path);
  return state;
}

export type GuardResult = { staff: StaffProfile } | { error: FormState };

/** Guard gabungan: Supabase terkonfigurasi, sesi ada, dan peran diizinkan. */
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

/** true bila error Supabase adalah pelanggaran unique (SQLSTATE 23505). */
export function isDuplicate(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error &&
    (error as { code?: string }).code === "23505";
}

/** true bila yang bentrok hanya nomor antrean, bukan slot dokter atau data lain. */
export function isQueueCollision(error: unknown): boolean {
  return typeof error === "object" && error !== null && "message" in error &&
    String((error as { message?: unknown }).message).includes("visits_queue_unique");
}
