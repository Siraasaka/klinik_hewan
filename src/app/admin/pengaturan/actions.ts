"use server";

import { revalidatePath, updateTag } from "next/cache";
import { isDuplicate, fieldErrors, guardStaff, type FormState } from "@/lib/action";
import { writeAudit } from "@/lib/auth/audit";
import {
  deleteService,
  getServiceWithPrices,
  insertPriceRow,
  insertService,
  updateNotificationTemplate,
  updatePriceRow,
  updateService,
} from "@/lib/db/services";
import { getServiceColors, saveServiceColors } from "@/lib/db/agenda";
import { savePaymentInstructions } from "@/lib/db/billing";
import { serviceColors } from "@/lib/domain/agenda";
import { CLINIC_PROFILE_TAG, getClinicProfile, saveClinicProfile } from "@/lib/db/clinic";
import { clinicProfileSchema, sniffImage, type ClinicProfile } from "@/lib/domain/clinic-profile";
import { templateSchema } from "@/lib/domain/notification-template";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { todayWib } from "@/lib/domain/scheduling";
import { parseRupiahInput, planPriceChange, serviceSchema } from "@/lib/domain/service";

const PATH = "/admin/pengaturan";
const ROLES = ["admin"] as const;

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String((error as { message?: unknown })?.message ?? error);
}

function isForeignKey(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error &&
    (error as { code?: string }).code === "23503";
}

export async function saveServiceAction(id: string | null, formData: FormData): Promise<FormState> {
  const g = await guardStaff([...ROLES], PATH);
  if ("error" in g) return g.error;
  revalidatePath(PATH);

  const parsed = serviceSchema.safeParse({
    code: formData.get("code") ?? "",
    name: formData.get("name") ?? "",
    category: formData.get("category") ?? "",
    duration_minutes: formData.get("duration") ?? "",
    description: formData.get("description") ?? "",
  });
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };

  try {
    const before = id ? await getServiceWithPrices(id) : null;
    const entityId = id ? (await updateService(id, parsed.data), id) : (await insertService(parsed.data)).id;
    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: id ? "service.update" : "service.create",
      entityType: "services",
      entityId,
      before: before && { code: before.code, name: before.name, category: before.category, duration_minutes: before.duration_minutes },
      after: parsed.data,
    });
  } catch (error) {
    if (isDuplicate(error)) return { ok: false, errors: { code: ["Kode sudah dipakai."] } };
    console.error("[service.save]", errorText(error));
    return { ok: false, message: "Gagal menyimpan layanan." };
  }
  return { ok: true };
}

export async function setServiceActiveAction(id: string, active: boolean): Promise<FormState> {
  const g = await guardStaff([...ROLES], PATH);
  if ("error" in g) return g.error;
  revalidatePath(PATH);
  try {
    await updateService(id, { active });
    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: active ? "service.activate" : "service.deactivate",
      entityType: "services",
      entityId: id,
      after: { active },
    });
  } catch (error) {
    console.error("[service.active]", errorText(error));
    return { ok: false, message: "Gagal mengubah status layanan." };
  }
  return { ok: true };
}

export async function deleteServiceAction(id: string): Promise<FormState> {
  const g = await guardStaff([...ROLES], PATH);
  if ("error" in g) return g.error;
  try {
    const service = await getServiceWithPrices(id);
    if (!service) return { ok: false, message: "Layanan tidak ditemukan." };
    const grooming = await (await getSupabaseServerClient())
      .from("grooming_bookings")
      .select("id", { count: "exact", head: true })
      .eq("service_id", id);
    if (grooming.error) throw grooming.error;
    if ((grooming.count ?? 0) > 0) {
      return {
        ok: false,
        message: "Layanan sudah dipakai di kunjungan atau booking. Nonaktifkan layanan ini sebagai gantinya.",
      };
    }
    await deleteService(id);
    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "service.delete",
      entityType: "services",
      entityId: id,
      before: {
        code: service.code,
        name: service.name,
        category: service.category,
        duration_minutes: service.duration_minutes,
        active: service.active,
      },
    });
    revalidatePath(PATH);
  } catch (error) {
    if (isForeignKey(error)) {
      return {
        ok: false,
        message: "Layanan sudah dipakai di kunjungan atau booking. Nonaktifkan layanan ini sebagai gantinya.",
      };
    }
    console.error("[service.delete]", errorText(error));
    return { ok: false, message: "Gagal menghapus layanan." };
  }
  return { ok: true };
}

export async function setServicePriceAction(id: string, amount: string, from: string): Promise<FormState> {
  const g = await guardStaff([...ROLES], PATH);
  if ("error" in g) return g.error;
  revalidatePath(PATH);

  const price = parseRupiahInput(amount);
  if (price === null) return { ok: false, message: "Isi tarif dengan angka bulat." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) return { ok: false, message: "Tanggal tidak valid." };

  try {
    const service = await getServiceWithPrices(id);
    if (!service) return { ok: false, message: "Layanan tidak ditemukan." };
    const plan = planPriceChange(service.prices, from, todayWib());
    if (plan.kind === "update") {
      await updatePriceRow(plan.id, { price });
    } else {
      await insertPriceRow(id, price, from);
      if (plan.close) await updatePriceRow(plan.close.id, { valid_to: plan.close.valid_to });
    }
    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "service.price",
      entityType: "services",
      entityId: id,
      before: { prices: service.prices },
      after: { price, valid_from: from },
    });
  } catch (error) {
    const message = errorText(error);
    if (message.includes("masa lalu")) return { ok: false, message };
    console.error("[service.price]", message);
    return { ok: false, message: "Gagal menyimpan tarif." };
  }
  return { ok: true };
}

export async function saveTemplateAction(
  key: string,
  input: { title: string; body: string; active: boolean },
): Promise<FormState> {
  const g = await guardStaff([...ROLES], PATH);
  if ("error" in g) return g.error;
  revalidatePath(PATH);

  const parsed = templateSchema(key).safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  try {
    const saved = await updateNotificationTemplate(key, parsed.data);
    if (!saved) return { ok: false, message: "Template tidak ditemukan." };
    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "notification_template.update",
      entityType: "notification_templates",
      entityId: key,
      after: parsed.data,
    });
  } catch (error) {
    console.error("[template.save]", errorText(error));
    return { ok: false, message: "Gagal menyimpan template." };
  }
  return { ok: true };
}

const IMAGE_SLOTS = ["logo", "landing", "favicon", "app-icon"] as const;
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

export async function saveClinicProfileAction(profile: ClinicProfile): Promise<FormState> {
  const g = await guardStaff([...ROLES], PATH);
  if ("error" in g) return g.error;
  revalidatePath(PATH);

  const parsed = clinicProfileSchema.safeParse(profile);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  try {
    const before = await getClinicProfile();
    await saveClinicProfile(parsed.data);
    updateTag(CLINIC_PROFILE_TAG);
    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "clinic_settings.update",
      entityType: "clinic_settings",
      entityId: "1",
      before,
      after: parsed.data,
    });
  } catch (error) {
    console.error("[clinic.save]", errorText(error));
    return { ok: false, message: "Gagal menyimpan profil." };
  }
  return { ok: true, message: "Tersimpan" };
}

export async function uploadClinicImageAction(formData: FormData): Promise<FormState & { url?: string }> {
  const g = await guardStaff([...ROLES], PATH);
  if ("error" in g) return g.error;

  const slot = String(formData.get("slot"));
  const file = formData.get("file");
  if (!IMAGE_SLOTS.includes(slot as (typeof IMAGE_SLOTS)[number]) || !(file instanceof File)) {
    return { ok: false, message: "Berkas tidak valid." };
  }
  if (file.size > MAX_IMAGE_BYTES) return { ok: false, message: "Maksimal 2 MB." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const ext = sniffImage(bytes);
  if (!ext) return { ok: false, message: "Gunakan PNG, JPEG, atau WebP." };

  const supabase = await getSupabaseServerClient();
  const path = `${slot}-${Date.now()}.${ext}`;
  const { error } = await supabase.storage
    .from("clinic-assets")
    .upload(path, bytes, { contentType: ext === "jpg" ? "image/jpeg" : `image/${ext}`, upsert: false });
  if (error) {
    console.error("[clinic.upload]", error.message);
    return { ok: false, message: "Gagal mengunggah gambar." };
  }
  return { ok: true, url: supabase.storage.from("clinic-assets").getPublicUrl(path).data.publicUrl };
}

export async function saveServiceColorsAction(input: unknown): Promise<FormState> {
  const g = await guardStaff([...ROLES], PATH);
  if ("error" in g) return g.error;
  revalidatePath(PATH);
  revalidatePath("/admin");
  const colors = serviceColors(input);
  try {
    const before = await getServiceColors();
    await saveServiceColors(colors);
    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "settings.service_colors",
      entityType: "clinic_settings",
      entityId: "1",
      before,
      after: colors,
    });
  } catch (error) {
    console.error("[service.colors]", errorText(error));
    return { ok: false, message: "Gagal menyimpan warna." };
  }
  return { ok: true };
}

export async function savePaymentInstructionsAction(value: string): Promise<FormState> {
  const g = await guardStaff([...ROLES], PATH);
  if ("error" in g) return g.error;
  revalidatePath(PATH);
  const text = value.trim().slice(0, 600) || null;
  try {
    await savePaymentInstructions(text);
    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "settings.payment_instructions",
      entityType: "clinic_settings",
      entityId: "1",
      after: { payment_instructions: text },
    });
  } catch (error) {
    console.error("[settings.payment_instructions]", errorText(error));
    return { ok: false, message: "Gagal menyimpan." };
  }
  return { ok: true };
}
