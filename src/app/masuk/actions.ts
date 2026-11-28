"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { fail, fieldErrors, text, type FormState } from "@/lib/action";
import { getSession, landingPath } from "@/lib/auth/session";
import { isValidPhone, normalizePhone } from "@/lib/domain/patient";
import { getSupabaseServerClient } from "@/lib/supabase/server";

const PATH = "/masuk";

import { writeAudit } from "@/lib/auth/audit";

/**
 * Menentukan tujuan setelah login berhasil sekaligus mencatat audit login.
 * Dipanggil dari form login (client) setelah sesi Supabase tersimpan di cookie;
 * server membaca cookie itu dan memilih dashboard staf atau portal klien.
 */
export async function resolveLanding(next: string | null): Promise<string> {
  const session = await getSession();
  if (session) {
    await writeAudit({
      actorId: session.userId,
      actorRole: session.staff?.role ?? "client",
      action: "auth.login",
      entityType: "auth",
      entityId: session.userId,
    });
  }
  return landingPath(session, next);
}

const signUpSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, "Nama minimal 2 karakter")
    .max(120, "Nama maksimal 120 karakter"),
  phone: z
    .string()
    .trim()
    .min(1, "Nomor WhatsApp wajib diisi")
    .transform(normalizePhone)
    .refine(isValidPhone, "Nomor WhatsApp tidak valid. Contoh: 0812 3456 7890"),
  email: z
    .string()
    .trim()
    .transform((value) => value.toLowerCase())
    .refine(
      (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
      "Format email tidak valid",
    ),
  password: z
    .string()
    .min(8, "Kata sandi minimal 8 karakter")
    .max(72, "Kata sandi maksimal 72 karakter"),
});

/** Pesan aman untuk pengguna; null berarti pesan mentah tidak dikenali. */
function signUpMessage(rawMessage: string): string | null {
  const raw = rawMessage.toLowerCase();
  if (raw.includes("already registered")) return "Email sudah terdaftar. Silakan masuk.";
  if (raw.includes("rate limit")) {
    return "Batas pengiriman email tercapai. Coba lagi nanti, atau minta admin mengaktifkan akun Anda.";
  }
  if (raw.includes("signups not allowed") || raw.includes("signup is disabled")) {
    return "Pendaftaran mandiri dinonaktifkan. Hubungi klinik.";
  }
  if (raw.includes("invalid") && raw.includes("email")) {
    return "Email tidak valid. Gunakan alamat email yang aktif.";
  }
  return null;
}

/**
 * Pendaftaran klien mandiri. Akun auth dibuat lewat Supabase; trigger
 * `app.handle_new_client()` (migrasi 0014/0041) membuat/menautkan baris `owners`
 * berdasarkan metadata `account_type = 'client'`.
 */
export async function signUpAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = signUpSchema.safeParse({
    full_name: text(formData, "full_name"),
    phone: text(formData, "phone"),
    email: text(formData, "email"),
    password: text(formData, "password"),
  });

  if (!parsed.success) {
    return fail(PATH, {
      ok: false,
      message: "Periksa kembali data pendaftaran.",
      errors: fieldErrors(parsed.error),
    });
  }

  const { full_name, phone, email, password } = parsed.data;
  const supabase = await getSupabaseServerClient();

  // Origin runtime (produksi/preview/localhost); Supabase tetap memvalidasinya
  // terhadap daftar Redirect URLs sebelum mengirim tautan.
  const origin = (await headers()).get("origin");

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name,
        phone,
        account_type: "client",
      },
      ...(origin ? { emailRedirectTo: `${origin}/masuk` } : {}),
    },
  });

  if (error) {
    const message = signUpMessage(error.message);
    if (!message) console.error("[signup]", error.message);
    return fail(PATH, {
      ok: false,
      message: message ?? "Pendaftaran gagal. Coba lagi atau hubungi klinik.",
    });
  }

  // Bila konfirmasi email dimatikan, Supabase langsung memberi sesi.
  if (data.session) {
    revalidatePath("/portal");
    redirect("/portal");
  }

  revalidatePath(PATH);
  return {
    ok: true,
    message:
      "Akun dibuat. Cek email untuk konfirmasi, lalu masuk dengan akun tersebut.",
  };
}
