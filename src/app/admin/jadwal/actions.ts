"use server";

import { revalidatePath } from "next/cache";
import { fail, fieldErrors, type FormState, guardStaff, text } from "@/lib/action";
import { writeAudit } from "@/lib/auth/audit";
import {
  confirmBookingWithVisit,
  decideBookingRequest,
  getBookingRequest,
  type BookingStatus,
} from "@/lib/db/bookings";
import {
  findOwnerByPhone,
  findPetByOwnerAndName,
  insertOwnerMinimal,
  insertPetMinimal,
} from "@/lib/db/patients";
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
const SCHEDULE_WRITERS: StaffRole[] = ["owner", "admin"];
const BOOKING_WRITERS: StaffRole[] = ["owner", "admin", "receptionist"];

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

const DECISIONS: Record<string, Extract<BookingStatus, "confirmed" | "rejected" | "cancelled">> = {
  confirm: "confirmed",
  reject: "rejected",
  cancel: "cancelled",
};

export async function decideBookingAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff(BOOKING_WRITERS, PATH);
  if ("error" in g) return g.error;

  const id = text(formData, "id");
  if (!idSchema.safeParse(id).success) {
    return fail(PATH, { ok: false, message: "Permintaan booking tidak valid." });
  }

  const status = DECISIONS[text(formData, "decision")];
  if (!status) return fail(PATH, { ok: false, message: "Keputusan tidak dikenal." });

  const note = text(formData, "note").trim().slice(0, 300) || null;

  // Konfirmasi booking wajib membuat kunjungan (source 'public') sekaligus
  // menautkannya. Nama & telepon dari form publik dicocokkan ke pemilik/hewan
  // yang sudah ada; bila belum ada, dibuat baru supaya kunjungan punya FK.
  if (status === "confirmed") {
    const booking = await getBookingRequest(id);
    if (!booking) return fail(PATH, { ok: false, message: "Permintaan booking tidak ditemukan." });
    if (booking.status !== "pending") {
      return fail(PATH, { ok: false, message: "Permintaan sudah diputuskan." });
    }

    try {
      let ownerId = (await findOwnerByPhone(booking.phone))?.id ?? null;
      if (!ownerId) {
        ownerId = await insertOwnerMinimal({
          full_name: booking.owner_name,
          phone: booking.phone,
          email: null,
        });
      }

      let petId = (await findPetByOwnerAndName(ownerId, booking.pet_name))?.id ?? null;
      if (!petId) {
        petId = await insertPetMinimal(ownerId, {
          name: booking.pet_name,
          species: booking.species,
          breed: null,
          sex: "tidak_diketahui",
        });
      }

      const result = await confirmBookingWithVisit(id, g.staff.id, note, {
        pet_id: petId,
        owner_id: ownerId,
        service_id: booking.service_id,
        notes: null,
      });

      await writeAudit({
        actorId: g.staff.id,
        actorRole: g.staff.role,
        action: "booking.decide",
        entityType: "booking_requests",
        entityId: id,
        before: { status: "pending" },
        after: { status: result.booking.status, note, visit_id: result.visitId },
      });

      await writeAudit({
        actorId: g.staff.id,
        actorRole: g.staff.role,
        action: "visit.create",
        entityType: "visits",
        entityId: result.visitId,
        after: { source: "public", status: "confirmed" },
      });

      revalidatePath(PATH);
      revalidatePath("/admin/antrean");
      return {
        ok: true,
        message: "Booking dikonfirmasi dan kunjungan dibuat. Hubungi pemilik lewat WhatsApp.",
      };
    } catch (error) {
      console.error("[booking.confirm]", error);
      return fail(PATH, { ok: false, message: "Gagal mengonfirmasi booking. Coba lagi." });
    }
  }

  let updated;
  try {
    updated = await decideBookingRequest(id, status, g.staff.id, note);
  } catch (error) {
    console.error("[booking.decide]", error);
    const message =
      error instanceof Error && error.message.includes("sudah diputuskan")
        ? error.message
        : "Gagal menyimpan keputusan. Coba lagi.";
    return fail(PATH, { ok: false, message });
  }

  await writeAudit({
    actorId: g.staff.id,
    actorRole: g.staff.role,
    action: "booking.decide",
    entityType: "booking_requests",
    entityId: id,
    before: { status: "pending" },
    after: { status: updated.status, note },
  });

  revalidatePath(PATH);
  return {
    ok: true,
    message: status === "rejected" ? "Booking ditolak." : "Booking dibatalkan.",
  };
}
