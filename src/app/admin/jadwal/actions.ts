"use server";

import { revalidatePath } from "next/cache";
import { fail, fieldErrors, type FormState, guardStaff, text } from "@/lib/action";
import { writeAudit } from "@/lib/auth/audit";
import {
  deleteTimeOff,
  insertScheduleRule,
  insertTimeOff,
  setScheduleRuleActive,
} from "@/lib/db/scheduling";
import { idSchema } from "@/lib/domain/patient";
import { scheduleRuleSchema, timeOffSchema } from "@/lib/domain/scheduling";
import type { StaffRole } from "@/lib/nav";

const PATH = "/admin/jadwal";
const SCHEDULE_WRITERS: StaffRole[] = ["admin"];

export async function createScheduleAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff(SCHEDULE_WRITERS, PATH);
  if ("error" in g) return g.error;

  const parsed = scheduleRuleSchema.safeParse({
    staff_id: text(formData, "staff_id"),
    weekday: text(formData, "weekday"),
    start_time: text(formData, "start_time"),
    end_time: text(formData, "end_time"),
    slot_minutes: text(formData, "slot_minutes"),
  });

  if (!parsed.success) {
    return fail(PATH, {
      ok: false,
      message: "Periksa kembali jadwal dokter.",
      errors: fieldErrors(parsed.error),
    });
  }

  let id: string;
  try {
    id = await insertScheduleRule(parsed.data);
  } catch (error) {
    console.error("[schedule.create]", error);
    return fail(PATH, { ok: false, message: "Gagal menyimpan jadwal. Coba lagi." });
  }

  await writeAudit({
    actorId: g.staff.id,
    actorRole: g.staff.role,
    action: "schedule.create",
    entityType: "doctor_schedules",
    entityId: id,
    after: parsed.data,
  });

  revalidatePath(PATH);
  return { ok: true, message: "Jadwal dokter ditambahkan." };
}

export async function toggleScheduleAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff(SCHEDULE_WRITERS, PATH);
  if ("error" in g) return g.error;

  const id = text(formData, "id");
  if (!idSchema.safeParse(id).success) {
    return fail(PATH, { ok: false, message: "Jadwal tidak valid." });
  }

  const active = text(formData, "active") === "true";

  try {
    await setScheduleRuleActive(id, active);
  } catch (error) {
    console.error("[schedule.toggle]", error);
    return fail(PATH, { ok: false, message: "Gagal mengubah status jadwal. Coba lagi." });
  }

  await writeAudit({
    actorId: g.staff.id,
    actorRole: g.staff.role,
    action: "schedule.toggle",
    entityType: "doctor_schedules",
    entityId: id,
    after: { active },
  });

  revalidatePath(PATH);
  return { ok: true, message: active ? "Jadwal diaktifkan." : "Jadwal dinonaktifkan." };
}

export async function createTimeOffAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff(SCHEDULE_WRITERS, PATH);
  if ("error" in g) return g.error;

  const parsed = timeOffSchema.safeParse({
    staff_id: text(formData, "staff_id"),
    start: text(formData, "start"),
    end: text(formData, "end"),
    reason: text(formData, "reason"),
  });

  if (!parsed.success) {
    return fail(PATH, {
      ok: false,
      message: "Periksa kembali jam libur.",
      errors: fieldErrors(parsed.error),
    });
  }

  let id: string;
  try {
    id = await insertTimeOff(parsed.data);
  } catch (error) {
    console.error("[time_off.create]", error);
    return fail(PATH, { ok: false, message: "Gagal menyimpan jam libur. Coba lagi." });
  }

  await writeAudit({
    actorId: g.staff.id,
    actorRole: g.staff.role,
    action: "time_off.create",
    entityType: "staff_time_off",
    entityId: id,
    after: parsed.data,
  });

  revalidatePath(PATH);
  return { ok: true, message: "Jam libur disimpan dan slot terkait diblokir." };
}

export async function deleteTimeOffAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff(SCHEDULE_WRITERS, PATH);
  if ("error" in g) return g.error;

  const id = text(formData, "id");
  if (!idSchema.safeParse(id).success) {
    return fail(PATH, { ok: false, message: "Jam libur tidak valid." });
  }

  let removed;
  try {
    removed = await deleteTimeOff(id);
  } catch (error) {
    console.error("[time_off.delete]", error);
    return fail(PATH, { ok: false, message: "Gagal menghapus jam libur. Coba lagi." });
  }

  if (!removed) return fail(PATH, { ok: false, message: "Jam libur sudah tidak ada." });

  await writeAudit({
    actorId: g.staff.id,
    actorRole: g.staff.role,
    action: "time_off.delete",
    entityType: "staff_time_off",
    entityId: id,
    before: removed,
  });

  revalidatePath(PATH);
  return { ok: true, message: "Jam libur dihapus, slot kembali tersedia." };
}
