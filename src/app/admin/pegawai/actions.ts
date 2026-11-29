"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { fieldErrors, guardStaff, type FormState } from "@/lib/action";
import { writeAudit } from "@/lib/auth/audit";
import { countRecentStaffCreates, getStaffRow, updateStaffRow } from "@/lib/db/staff";
import { inviteStaffSchema, updateStaffSchema } from "@/lib/domain/staff";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSupabaseServerClient } from "@/lib/supabase/server";

const PATH = "/admin/pegawai";
const ROLES = ["admin"] as const;

const NO_KEY: FormState = {
  ok: false,
  message: "Kunci server (SUPABASE_SERVICE_ROLE_KEY) belum diisi di .env.local.",
};

function read(formData: FormData, keys: string[]) {
  return Object.fromEntries(keys.map((k) => [k, String(formData.get(k) ?? "")]));
}

/** Tujuan tautan email (undangan / ubah sandi). Supabase memvalidasi ke Redirect URLs. */
async function callbackUrl(): Promise<string> {
  const h = await headers();
  const origin = h.get("origin") ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  return `${origin}/auth/callback`;
}

/**
 * Undang pegawai: akun Auth dibuat tanpa sandi, Supabase mengirim email
 * "Gabung". Pegawai membuat sandi sendiri lewat /masuk/sandi-baru.
 */
export async function inviteStaffAction(formData: FormData): Promise<FormState> {
  const g = await guardStaff([...ROLES], PATH);
  if ("error" in g) return g.error;
  revalidatePath(PATH);

  const parsed = inviteStaffSchema.safeParse(read(formData, ["full_name", "email", "role"]));
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  const admin = getSupabaseAdminClient();
  if (!admin) return NO_KEY;
  if ((await countRecentStaffCreates(g.staff.id)) >= 10) {
    return { ok: false, message: "Batas 10 undangan per jam tercapai. Coba lagi nanti." };
  }

  const { email, ...profile } = parsed.data;
  const { data: invited, error: authError } = await admin.auth.admin.inviteUserByEmail(email, {
    data: { full_name: profile.full_name, role: profile.role, account_type: "staff" },
    redirectTo: await callbackUrl(),
  });
  if (authError || !invited.user) {
    const taken = authError?.message.toLowerCase().includes("already");
    if (!taken) console.error("[staff.invite]", authError?.message);
    return taken
      ? { ok: false, errors: { email: ["Email sudah dipakai akun lain."] } }
      : { ok: false, message: "Gagal mengirim undangan. Coba lagi." };
  }

  const { error: rowError } = await admin.from("staff").insert({ id: invited.user.id, email, ...profile });
  if (rowError) {
    // Kompensasi: jangan tinggalkan akun Auth tanpa baris staff.
    await admin.auth.admin.deleteUser(invited.user.id);
    console.error("[staff.invite.row]", rowError.message);
    return { ok: false, message: "Gagal menyimpan data pegawai." };
  }

  await writeAudit({
    actorId: g.staff.id,
    actorRole: g.staff.role,
    action: "staff.create",
    entityType: "staff",
    entityId: invited.user.id,
    after: { email, ...profile },
  });
  return { ok: true, message: `Undangan dikirim ke ${email}.` };
}

/** Kirim ulang undangan untuk pegawai yang belum bergabung. */
export async function resendInviteAction(id: string): Promise<FormState> {
  const g = await guardStaff([...ROLES], PATH);
  if ("error" in g) return g.error;
  const admin = getSupabaseAdminClient();
  if (!admin) return NO_KEY;
  const target = await getStaffRow(id);
  if (!target?.email) return { ok: false, message: "Pegawai tidak ditemukan." };

  const { error } = await admin.auth.admin.inviteUserByEmail(target.email, { redirectTo: await callbackUrl() });
  if (error) {
    console.error("[staff.reinvite]", error.message);
    return { ok: false, message: "Gagal mengirim ulang. Coba beberapa menit lagi." };
  }
  await writeAudit({
    actorId: g.staff.id,
    actorRole: g.staff.role,
    action: "staff.reinvite",
    entityType: "staff",
    entityId: id,
  });
  return { ok: true, message: `Undangan dikirim ulang ke ${target.email}.` };
}

export async function updateStaffAction(id: string, formData: FormData): Promise<FormState> {
  const g = await guardStaff([...ROLES], PATH);
  if ("error" in g) return g.error;
  revalidatePath(PATH);

  const before = await getStaffRow(id);
  if (!before) return { ok: false, message: "Pegawai tidak ditemukan." };
  const self = id === g.staff.id;
  // Peran sendiri tidak diubah dari UI.
  const role = self ? before.role : String(formData.get("role") ?? before.role);
  const parsed = updateStaffSchema.safeParse({ ...read(formData, ["full_name", "phone", "title"]), role });
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };

  const patch = { ...parsed.data, role: self ? before.role : parsed.data.role };
  try {
    await updateStaffRow(id, patch);
  } catch (error) {
    console.error("[staff.update]", error);
    return { ok: false, message: "Gagal menyimpan." };
  }
  await writeAudit({
    actorId: g.staff.id,
    actorRole: g.staff.role,
    action: before.role !== patch.role ? "staff.role_change" : "staff.update",
    entityType: "staff",
    entityId: id,
    before: { full_name: before.full_name, phone: before.phone, role: before.role, title: before.title },
    after: patch,
  });
  return { ok: true };
}

export async function setStaffActiveAction(id: string, active: boolean): Promise<FormState> {
  const g = await guardStaff([...ROLES], PATH);
  if ("error" in g) return g.error;
  revalidatePath(PATH);
  if (id === g.staff.id) return { ok: false, message: "Tidak bisa menonaktifkan akun sendiri." };
  try {
    await updateStaffRow(id, { active });
  } catch (error) {
    console.error("[staff.active]", error);
    return { ok: false, message: "Gagal mengubah status." };
  }
  await writeAudit({
    actorId: g.staff.id,
    actorRole: g.staff.role,
    action: active ? "staff.activate" : "staff.deactivate",
    entityType: "staff",
    entityId: id,
    after: { active },
  });
  return { ok: true };
}

/** Kirim email "ubah sandi" ke pegawai (sama dengan Lupa sandi; tidak butuh kunci server). */
export async function sendStaffPasswordResetAction(id: string): Promise<FormState> {
  const g = await guardStaff([...ROLES], PATH);
  if ("error" in g) return g.error;
  const target = await getStaffRow(id);
  if (!target?.email) return { ok: false, message: "Pegawai tidak ditemukan." };

  const supabase = await getSupabaseServerClient();
  const { error } = await supabase.auth.resetPasswordForEmail(target.email, { redirectTo: await callbackUrl() });
  if (error) {
    console.error("[staff.reset]", error.message);
    return { ok: false, message: "Gagal mengirim email. Coba beberapa menit lagi." };
  }
  await writeAudit({
    actorId: g.staff.id,
    actorRole: g.staff.role,
    action: "staff.password_reset",
    entityType: "staff",
    entityId: id,
  });
  return { ok: true, message: `Email ubah sandi dikirim ke ${target.email}.` };
}
