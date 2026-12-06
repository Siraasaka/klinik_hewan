"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fieldErrors, isDuplicate, text, type FormState } from "@/lib/action";
import { writeAudit } from "@/lib/auth/audit";
import { getSession } from "@/lib/auth/session";
import { normalizePhone, isValidPhone, PET_SEX, PET_SPECIES } from "@/lib/domain/patient";
import { getSupabaseServerClient } from "@/lib/supabase/server";

const PATH = "/portal/akun";

const profileSchema = z.object({
  full_name: z.string().trim().min(2, "Nama minimal 2 karakter").max(120),
  phone: z
    .string()
    .trim()
    .transform(normalizePhone)
    .refine(isValidPhone, "Nomor WhatsApp tidak valid. Contoh: 0812 3456 7890"),
  address: z.string().trim().max(300).transform((v) => v || null),
});

const newPetSchema = z.object({
  name: z.string().trim().min(1, "Nama hewan wajib diisi").max(80),
  species: z.enum(PET_SPECIES, { message: "Pilih jenis hewan" }),
  breed: z.string().trim().max(80).transform((v) => v || null),
  sex: z.enum(PET_SEX, { message: "Pilih jenis kelamin" }),
  birth_date: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Tanggal lahir tidak valid")
    .transform((v) => v || null),
});

/** Sesi klien yang sudah tertaut ke data klien. */
async function clientSession() {
  const session = await getSession();
  return session?.ownerId ? { userId: session.userId, ownerId: session.ownerId } : null;
}

export async function updateOwnProfileAction(_prev: FormState, formData: FormData): Promise<FormState> {
  revalidatePath(PATH);
  const me = await clientSession();
  if (!me) return { ok: false, message: "Sesi berakhir. Silakan masuk lagi." };

  const parsed = profileSchema.safeParse({
    full_name: text(formData, "full_name"),
    phone: text(formData, "phone"),
    address: text(formData, "address"),
  });
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };

  const supabase = await getSupabaseServerClient();
  const { error } = await supabase.from("clients").update(parsed.data).eq("id", me.ownerId);
  if (error) {
    if (isDuplicate(error)) return { ok: false, errors: { phone: ["Nomor ini sudah terdaftar di klinik. Hubungi klinik."] } };
    console.error("[portal.profile]", error.message);
    return { ok: false, message: "Gagal menyimpan. Coba lagi." };
  }
  await writeAudit({
    actorId: me.userId,
    actorRole: "client",
    action: "client.self_update",
    entityType: "clients",
    entityId: me.ownerId,
    after: parsed.data,
  });
  return { ok: true, message: "Tersimpan." };
}

export async function addOwnPetAction(_prev: FormState, formData: FormData): Promise<FormState> {
  revalidatePath(PATH);
  const me = await clientSession();
  if (!me) return { ok: false, message: "Sesi berakhir. Silakan masuk lagi." };

  const parsed = newPetSchema.safeParse({
    name: text(formData, "name"),
    species: text(formData, "species"),
    breed: text(formData, "breed"),
    sex: text(formData, "sex"),
    birth_date: text(formData, "birth_date"),
  });
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };

  const supabase = await getSupabaseServerClient();
  // Tanpa RETURNING: policy baca pets (app.owns_pet) belum melihat baris baru
  // di statement yang sama, jadi insert+select ditolak RLS. ID dibuat di sini.
  const id = randomUUID();
  const { error } = await supabase.from("pets").insert({ ...parsed.data, id, client_id: me.ownerId });
  if (error) {
    if (isDuplicate(error)) {
      return { ok: false, errors: { name: ["Nama hewan sudah dipakai untuk akun ini."] } };
    }
    console.error("[portal.add_pet]", error.message);
    return { ok: false, message: "Gagal menambah hewan. Coba lagi." };
  }
  await writeAudit({
    actorId: me.userId,
    actorRole: "client",
    action: "pet.self_create",
    entityType: "pets",
    entityId: id,
    after: parsed.data,
  });
  return { ok: true, message: "Hewan ditambahkan." };
}
