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

// Sama dengan aturan Supabase Auth proyek ini (huruf kecil + besar + angka);
// kalau beda, Supabase menolak dengan pesan yang tidak dikenali form.
const passwordSchema = z
  .string()
  .min(8, "Kata sandi minimal 8 karakter")
  .max(72, "Kata sandi maksimal 72 karakter")
  .refine(
    (value) => /[a-z]/.test(value) && /[A-Z]/.test(value) && /[0-9]/.test(value),
    "Kata sandi harus ada huruf kecil, huruf besar, dan angka",
  );

const emailSchema = z
  .string()
  .trim()
  .transform((value) => value.toLowerCase())
  .refine((value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), "Format email tidak valid");

/**
 * Catat login gagal. Login berjalan di browser lewat Supabase, jadi saat gagal
 * belum ada sesi; RPC `log_failed_login` (security definer) yang menulis audit.
 */
export async function auditFailedLogin(email: string): Promise<void> {
  const parsed = emailSchema.safeParse(email);
  if (!parsed.success) return;

  const supabase = await getSupabaseServerClient();
  const { error } = await supabase.rpc("log_failed_login", { p_email: parsed.data });
  if (error) console.error("[login.audit]", error.message);
}

/** Origin runtime untuk tautan email; Supabase memvalidasinya ke Redirect URLs. */
async function origin(): Promise<string> {
  const h = await headers();
  return h.get("origin") ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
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
  email: emailSchema,
  password: passwordSchema,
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
  if (raw.includes("password")) return "Kata sandi terlalu lemah. Pakai huruf kecil, huruf besar, dan angka.";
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

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name,
        phone,
        account_type: "client",
      },
      emailRedirectTo: `${await origin()}/auth/callback`,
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

  // Konfirmasi email aktif + email sudah terdaftar: Supabase mengembalikan user
  // palsu tanpa identities (anti-enumerasi) dan tidak mengirim email.
  if (data.user && data.user.identities?.length === 0) {
    return fail(PATH, { ok: false, message: "Email sudah terdaftar. Silakan masuk." });
  }

  revalidatePath(PATH);
  return {
    ok: true,
    message: `Tautan verifikasi dikirim ke ${email}. Klik tautan di email yang paling baru, lalu masuk.`,
  };
}

/** Kirim tautan ubah sandi. Pesan selalu sama supaya email terdaftar tidak bocor. */
export async function requestPasswordReset(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = emailSchema.safeParse(text(formData, "email"));
  if (!parsed.success) {
    return fail(PATH, { ok: false, errors: { email: [parsed.error.issues[0].message] } });
  }
  const supabase = await getSupabaseServerClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, {
    redirectTo: `${await origin()}/auth/callback`,
  });
  if (error?.message.toLowerCase().includes("rate limit")) {
    return fail(PATH, { ok: false, message: "Terlalu banyak permintaan. Coba lagi beberapa menit lagi." });
  }
  if (error) console.error("[reset]", error.message);
  return fail(PATH, {
    ok: true,
    message: `Kalau ${parsed.data} terdaftar, tautan ubah sandi sudah dikirim. Cek kotak masuk atau folder spam.`,
  });
}

/** Simpan sandi baru. Sesi berasal dari tautan reset (/auth/callback). */
export async function updatePassword(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const path = "/masuk/sandi-baru";
  const password = text(formData, "password");
  const parsed = passwordSchema.safeParse(password);
  if (!parsed.success) {
    return fail(path, { ok: false, errors: { password: [parsed.error.issues[0].message] } });
  }
  if (password !== text(formData, "confirm")) {
    return fail(path, { ok: false, errors: { confirm: ["Kata sandi tidak sama"] } });
  }
  const supabase = await getSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    const raw = error.message.toLowerCase();
    return fail(path, {
      ok: false,
      message: raw.includes("different from the old")
        ? "Sandi baru tidak boleh sama dengan sandi lama."
        : raw.includes("session")
          ? "Tautan sudah kedaluwarsa. Minta tautan ubah sandi lagi."
          : "Gagal menyimpan sandi. Coba lagi.",
    });
  }
  // Pegawai baru dari undangan: langsung masuk ke dashboard sesuai peran.
  if (text(formData, "undangan") === "1") redirect(landingPath(await getSession()));
  await supabase.auth.signOut();
  redirect("/masuk?pesan=sandi-diubah");
}
