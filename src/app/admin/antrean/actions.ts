"use server";

import { revalidatePath } from "next/cache";
import { fail, fieldErrors, type FormState, guardStaff, isDuplicate, text } from "@/lib/action";
import { writeAudit } from "@/lib/auth/audit";
import type { StaffProfile } from "@/lib/auth/session";
import {
  confirmBooking,
  decideBookingRequest,
  type BookingStatus,
} from "@/lib/db/bookings";
import { getActiveInvoiceByVisit } from "@/lib/db/billing";
import {
  findPetByOwnerAndName,
  getOwnerDetail,
  getPetById,
  insertOwner,
  insertPet,
} from "@/lib/db/patients";
import {
  listPublicBookedSlots,
  listPublicSchedule,
  listPublicTimeOff,
} from "@/lib/db/public-booking";
import {
  assignQueueNumber,
  createWalkInVisit,
  getVisit,
  insertVisit,
  insertVitals,
  updateVisit,
} from "@/lib/db/queue";
import { listActiveVisitServices } from "@/lib/db/services";
import {
  idSchema,
  ownerSchema,
  PatientError,
  petSchema,
} from "@/lib/domain/patient";
import {
  assertPriorityRequired,
  QueueError,
  requiredRoles,
  triageSchema,
} from "@/lib/domain/queue";
import {
  assertBookableDate,
  assertSlotAvailable,
  blockPastSlots,
  generateSlots,
  SchedulingError,
  todayWib,
  wibDate,
  type Slot,
} from "@/lib/domain/scheduling";
import {
  assertTransition,
  type VisitStatus,
} from "@/lib/domain/visit-status";
import type { StaffRole } from "@/lib/nav";

const PATH = "/admin/antrean";

const INTAKE_ROLES: StaffRole[] = ["admin", "receptionist"];
const CLINICAL_ROLES: StaffRole[] = ["admin", "vet", "paramedic"];
const BOOKING_WRITERS: StaffRole[] = ["admin", "receptionist"];

function optionalUuid(value: string): string | null {
  return value && idSchema.safeParse(value).success ? value : null;
}

const BOOKING_ROLES: StaffRole[] = ["admin", "receptionist", "vet", "paramedic"];
const BOOKING_PATH = "/admin";

async function loadBookingSlots(
  date: string,
  exclude?: { doctorId: string | null; scheduledAt: string | null },
): Promise<Slot[]> {
  const [schedule, timeOff, booked] = await Promise.all([
    listPublicSchedule(),
    listPublicTimeOff(),
    listPublicBookedSlots(date),
  ]);

  const excludeMs =
    exclude?.doctorId && exclude.scheduledAt ? Date.parse(exclude.scheduledAt) : null;
  const occupied = booked
    .map((row) => ({
      doctor_id: row.doctor_id,
      start: row.scheduled_at,
      end: row.scheduled_end_at,
    }))
    .filter(
      (row) =>
        !(
          exclude &&
          row.doctor_id === exclude.doctorId &&
          excludeMs !== null &&
          Date.parse(row.start) === excludeMs
        ),
    );

  return blockPastSlots(
    generateSlots({
      date,
      rules: schedule.map((row) => ({ ...row, active: true })),
      timeOff,
      occupied,
    }),
  );
}

function isSlotConflict(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    String((error as { message?: unknown }).message).includes("visits_doctor_slot_unique")
  );
}

async function resolveIntakePet(
  formData: FormData,
  staff: StaffProfile,
  path: string,
): Promise<{ clientId: string; petId: string } | { error: FormState }> {
  const petChoice = text(formData, "pet_id");

  if (petChoice === "__new__") {
    let clientId: string;

    if (text(formData, "owner_mode") === "new") {
      const parsedOwner = ownerSchema.safeParse({
        full_name: text(formData, "full_name"),
        phone: text(formData, "phone"),
        email: text(formData, "email"),
        address: text(formData, "address"),
        notes: "",
      });

      if (!parsedOwner.success) {
        return {
          error: fail(path, {
            ok: false,
            message: "Periksa data klien.",
            errors: fieldErrors(parsedOwner.error),
          }),
        };
      }

      try {
        clientId = await insertOwner(parsedOwner.data);
      } catch (error) {
        if (isDuplicate(error)) {
          return {
            error: fail(path, {
              ok: false,
              message: "Nomor WhatsApp sudah terdaftar.",
              errors: { phone: ["Nomor ini sudah dipakai klien lain."] },
            }),
          };
        }
        console.error("[visit.create] client", error);
        return { error: fail(path, { ok: false, message: "Gagal menyimpan klien. Coba lagi." }) };
      }

      await writeAudit({
        actorId: staff.id,
        actorRole: staff.role,
        action: "client.create",
        entityType: "clients",
        entityId: clientId,
        after: { full_name: parsedOwner.data.full_name, phone: parsedOwner.data.phone },
      });
    } else {
      clientId = text(formData, "owner_id");
      const owner = idSchema.safeParse(clientId).success
        ? await getOwnerDetail(clientId)
        : null;
      if (!owner) {
        return {
          error: fail(path, {
            ok: false,
            message: "Pilih klien yang sudah terdaftar.",
            errors: { owner_id: ["Klien tidak ditemukan."] },
          }),
        };
      }
    }

    const parsedPet = petSchema.safeParse({
      name: text(formData, "pet_name"),
      species: text(formData, "species"),
      breed: text(formData, "breed"),
      sex: text(formData, "sex"),
      birth_date: text(formData, "birth_date"),
      weight_kg: text(formData, "weight_kg"),
      color: "",
      microchip: "",
      notes: "",
    });

    if (!parsedPet.success) {
      return {
        error: fail(path, {
          ok: false,
          message: "Periksa data hewan.",
          errors: fieldErrors(parsedPet.error),
        }),
      };
    }

    let petId: string;
    let petCreated = false;
    try {
      petId = await insertPet(clientId, parsedPet.data, staff.id);
      petCreated = true;
    } catch (error) {
      if (isDuplicate(error)) {
        const existing = await findPetByOwnerAndName(clientId, parsedPet.data.name);
        if (existing) {
          petId = existing.id;
        } else {
          return {
            error: fail(path, {
              ok: false,
              message: "Nama hewan sudah dipakai.",
              errors: { name: ["Nama ini sudah ada untuk klien ini."] },
            }),
          };
        }
      } else {
        console.error("[visit.create] pet", error);
        return { error: fail(path, { ok: false, message: "Gagal menyimpan hewan. Coba lagi." }) };
      }
    }

    if (petCreated) {
      await writeAudit({
        actorId: staff.id,
        actorRole: staff.role,
        action: "pet.create",
        entityType: "pets",
        entityId: petId,
        after: {
          client_id: clientId,
          name: parsedPet.data.name,
          species: parsedPet.data.species,
        },
      });
    }

    return { clientId, petId };
  }

  if (!idSchema.safeParse(petChoice).success) {
    return {
      error: fail(path, {
        ok: false,
        message: "Pilih hewan yang sudah terdaftar, atau tambah hewan baru.",
        errors: { pet_id: ["Hewan wajib dipilih."] },
      }),
    };
  }

  try {
    const pet = await getPetById(petChoice);
    if (!pet) return { error: fail(path, { ok: false, message: "Hewan tidak ditemukan." }) };
    return { clientId: pet.client_id, petId: pet.id };
  } catch (error) {
    if (error instanceof PatientError) {
      return { error: fail(path, { ok: false, message: error.message }) };
    }
    console.error("[visit.create] pet", error);
    return { error: fail(path, { ok: false, message: "Gagal memeriksa data hewan. Coba lagi." }) };
  }
}

export async function checkInAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff(INTAKE_ROLES, PATH);
  if ("error" in g) return g.error;

  const mode = text(formData, "mode");
  const complaint = text(formData, "chief_complaint").trim().slice(0, 300) || null;
  const priority = text(formData, "priority") === "true";
  const serviceId = optionalUuid(text(formData, "service_id"));

  try {
    assertPriorityRequired(complaint, priority);
  } catch (error) {
    if (error instanceof QueueError) return fail(PATH, { ok: false, message: error.message });
    throw error;
  }

  if (mode === "booking") {
    const visitId = text(formData, "visit_id");
    if (!idSchema.safeParse(visitId).success) {
      return fail(PATH, { ok: false, message: "Kunjungan booking tidak valid." });
    }

    const visit = await getVisit(visitId);
    if (!visit) return fail(PATH, { ok: false, message: "Kunjungan tidak ditemukan." });

    const queueDate = todayWib();
    if (visit.scheduled_at && wibDate(visit.scheduled_at) > queueDate) {
      return fail(PATH, {
        ok: false,
        message: "Booking ini dijadwalkan pada tanggal lain. Check-in hanya bisa pada hari jadwal.",
      });
    }

    try {
      assertTransition(visit.status as VisitStatus, "checked_in", { priority: visit.priority });
    } catch {
      return fail(PATH, {
        ok: false,
        message: "Kunjungan ini sudah check-in atau statusnya tidak memungkinkan.",
      });
    }

    if (!visit.service_id && !serviceId) {
      return fail(PATH, {
        ok: false,
        message: "Booking ini belum punya layanan. Pilih layanan sebelum check-in.",
        errors: { service_id: ["Layanan wajib dipilih."] },
      });
    }

    try {
      const number = await assignQueueNumber(visitId, queueDate);
      await updateVisit(visitId, {
        status: "checked_in",
        checked_in_at: new Date().toISOString(),
        priority: priority || visit.priority,
        ...(complaint ? { chief_complaint: complaint } : {}),
        ...(!visit.service_id && serviceId ? { service_id: serviceId } : {}),
      });

      await writeAudit({
        actorId: g.staff.id,
        actorRole: g.staff.role,
        action: "visit.check_in",
        entityType: "visits",
        entityId: visitId,
        after: { status: "checked_in", queue_number: number },
      });

      revalidatePath(PATH);
      return { ok: true, message: `Check-in berhasil. Nomor antrean ${number}.` };
    } catch (error) {
      console.error("[visit.check_in]", error);
      return fail(PATH, { ok: false, message: "Gagal check-in. Coba lagi." });
    }
  }

  const doctorId = optionalUuid(text(formData, "doctor_id"));

  if (!serviceId) {
    return fail(PATH, {
      ok: false,
      message: "Pilih layanan kunjungan lebih dulu.",
      errors: { service_id: ["Layanan wajib dipilih."] },
    });
  }

  const pet = await resolveIntakePet(formData, g.staff, PATH);
  if ("error" in pet) return pet.error;
  const { clientId, petId } = pet;

  try {
    const visitId = await createWalkInVisit({
      pet_id: petId,
      client_id: clientId,
      doctor_id: doctorId,
      service_id: serviceId,
      source: "walk_in",
      status: "checked_in",
      scheduled_at: null,
      scheduled_end_at: null,
      priority,
      chief_complaint: complaint,
      notes: null,
      created_by: g.staff.id,
    });

    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "visit.create",
      entityType: "visits",
      entityId: visitId,
      after: {
        source: "walk_in",
        service_id: serviceId,
        priority,
        chief_complaint: complaint,
      },
    });

    revalidatePath(PATH);
    return { ok: true, message: "Pasien masuk antrean." };
  } catch (error) {
    console.error("[visit.create]", error);
    return fail(PATH, { ok: false, message: "Gagal membuat kunjungan. Coba lagi." });
  }
}

export async function triageAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff(CLINICAL_ROLES, PATH);
  if ("error" in g) return g.error;

  const visitId = text(formData, "visit_id");
  if (!idSchema.safeParse(visitId).success) {
    return fail(PATH, { ok: false, message: "Kunjungan tidak valid." });
  }

  const priority = text(formData, "priority") === "true";

  const parsed = triageSchema.safeParse({
    temperature_c: text(formData, "temperature_c"),
    heart_rate: text(formData, "heart_rate"),
    respiratory_rate: text(formData, "respiratory_rate"),
    weight_kg: text(formData, "weight_kg"),
    body_condition_score: text(formData, "body_condition_score"),
    mucous_membrane: text(formData, "mucous_membrane"),
    capillary_refill_time: text(formData, "capillary_refill_time"),
    pain_score: text(formData, "pain_score"),
    notes: text(formData, "notes"),
  });

  if (!parsed.success) {
    return fail(PATH, {
      ok: false,
      message: "Periksa kembali tanda vital.",
      errors: fieldErrors(parsed.error),
    });
  }

  const visit = await getVisit(visitId);
  if (!visit) return fail(PATH, { ok: false, message: "Kunjungan tidak ditemukan." });

  const from = visit.status as VisitStatus;
  if (from !== "checked_in" && from !== "triaged") {
    return fail(PATH, {
      ok: false,
      message: "Triase hanya untuk pasien yang sudah check-in atau sedang ditriase.",
    });
  }

  if (from === "checked_in") {
    try {
      assertTransition(from, "triaged", { priority: visit.priority });
    } catch {
      return fail(PATH, { ok: false, message: "Transisi ke triase tidak diizinkan." });
    }
  }

  try {
    assertPriorityRequired(visit.chief_complaint, priority);
  } catch (error) {
    if (error instanceof QueueError) return fail(PATH, { ok: false, message: error.message });
    throw error;
  }

  const v = parsed.data;
  try {
    const vitalId = await insertVitals({
      visit_id: visitId,
      pet_id: visit.pet_id,
      temperature_c: v.temperature_c,
      heart_rate: v.heart_rate,
      respiratory_rate: v.respiratory_rate,
      weight_kg: v.weight_kg,
      body_condition_score: v.body_condition_score,
      mucous_membrane: v.mucous_membrane,
      capillary_refill_time: v.capillary_refill_time,
      pain_score: v.pain_score,
      notes: v.notes,
      recorded_by: g.staff.id,
    });

    await updateVisit(visitId, {
      priority: priority || visit.priority,
      ...(from === "checked_in" ? { status: "triaged" } : {}),
    });

    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "vitals.record",
      entityType: "vitals",
      entityId: vitalId,
      after: { visit_id: visitId, priority },
    });

    if (from === "checked_in") {
      await writeAudit({
        actorId: g.staff.id,
        actorRole: g.staff.role,
        action: "visit.transition",
        entityType: "visits",
        entityId: visitId,
        before: { status: from },
        after: { status: "triaged" },
      });
    }

    revalidatePath(PATH);
    return { ok: true, message: "Triase disimpan. Pasien siap diperiksa." };
  } catch (error) {
    console.error("[vitals.record]", error);
    return fail(PATH, { ok: false, message: "Gagal menyimpan triase. Coba lagi." });
  }
}

export async function transitionVisitAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const visitId = text(formData, "visit_id");
  const to = text(formData, "to") as VisitStatus;

  if (!idSchema.safeParse(visitId).success) {
    return fail(PATH, { ok: false, message: "Kunjungan tidak valid." });
  }

  const visit = await getVisit(visitId);
  if (!visit) return fail(PATH, { ok: false, message: "Kunjungan tidak ditemukan." });

  const from = visit.status as VisitStatus;
  const roles = requiredRoles(from, to);
  const g = await guardStaff([...roles], PATH);
  if ("error" in g) return g.error;

  try {
    assertTransition(from, to, { priority: visit.priority });
  } catch {
    return fail(PATH, {
      ok: false,
      message: `Transisi ${from} → ${to} tidak diizinkan.`,
    });
  }

  if (to === "paid") {
    const invoice = await getActiveInvoiceByVisit(visitId);
    if (!invoice || invoice.status !== "paid") {
      return fail(PATH, {
        ok: false,
        message:
          "Tandai lunas lewat Kasir: buat invoice dan catat pembayaran sampai total terpenuhi.",
      });
    }
  }

  const now = new Date().toISOString();
  const patch: Record<string, unknown> = { status: to };
  if (to === "in_exam") patch.started_at = now;
  if (to === "awaiting_payment") patch.finished_at = now;
  if (to === "cancelled") patch.cancellation_reason = "Dibatalkan dari antrean";

  try {
    await updateVisit(visitId, patch);

    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "visit.transition",
      entityType: "visits",
      entityId: visitId,
      before: { status: from },
      after: { status: to },
    });

    revalidatePath(PATH);
    revalidatePath("/admin/pemeriksaan", "layout");
    return { ok: true, message: "Status kunjungan diperbarui." };
  } catch (error) {
    console.error("[visit.transition]", error);
    return fail(PATH, { ok: false, message: "Gagal mengubah status. Coba lagi." });
  }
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

  if (status === "confirmed") {
    try {
      const result = await confirmBooking(id, note);

      await writeAudit({
        actorId: g.staff.id,
        actorRole: g.staff.role,
        action: "visit.create",
        entityType: "visits",
        entityId: result.visitId,
        after: { source: "public", status: "confirmed" },
      });

      revalidatePath(PATH);
      return {
        ok: true,
        message: "Booking dikonfirmasi dan kunjungan dibuat. Hubungi klien lewat WhatsApp.",
      };
    } catch (error) {
      console.error("[booking.confirm]", error);
      const message =
        error instanceof Error && error.message.includes("sudah diputuskan")
          ? error.message
          : "Gagal mengonfirmasi booking. Coba lagi.";
      return fail(PATH, { ok: false, message });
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

export async function createStaffBookingAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff(BOOKING_ROLES, BOOKING_PATH);
  if ("error" in g) return g.error;

  const date = text(formData, "date");
  const slotStart = text(formData, "slot_start");
  const doctorId = text(formData, "doctor_id");
  const serviceId = optionalUuid(text(formData, "service_id"));
  const complaint = text(formData, "chief_complaint").trim().slice(0, 300) || null;

  if (!idSchema.safeParse(doctorId).success) {
    return fail(BOOKING_PATH, {
      ok: false,
      message: "Pilih dokter untuk jam tersebut.",
      errors: { doctor_id: ["Dokter wajib dipilih."] },
    });
  }

  if (!serviceId) {
    return fail(BOOKING_PATH, {
      ok: false,
      message: "Pilih layanan kunjungan lebih dulu.",
      errors: { service_id: ["Layanan wajib dipilih."] },
    });
  }

  const services = await listActiveVisitServices();
  if (!services.some((service) => service.id === serviceId)) {
    return fail(BOOKING_PATH, {
      ok: false,
      message: "Layanan tidak aktif atau tidak ditemukan.",
      errors: { service_id: ["Pilih layanan lain."] },
    });
  }

  let slot;
  try {
    assertBookableDate(date);
    if (wibDate(slotStart) !== date) {
      return fail(BOOKING_PATH, { ok: false, message: "Jadwal yang dipilih tidak valid." });
    }
    slot = assertSlotAvailable(await loadBookingSlots(date), doctorId, slotStart);
  } catch (error) {
    if (error instanceof SchedulingError) {
      return fail(BOOKING_PATH, { ok: false, message: error.message });
    }
    console.error("[booking.create] slot", error);
    return fail(BOOKING_PATH, { ok: false, message: "Gagal memeriksa ketersediaan. Coba lagi." });
  }

  const pet = await resolveIntakePet(formData, g.staff, BOOKING_PATH);
  if ("error" in pet) return pet.error;

  try {
    const visitId = await insertVisit({
      pet_id: pet.petId,
      client_id: pet.clientId,
      doctor_id: doctorId,
      service_id: serviceId,
      source: "internal",
      status: "confirmed",
      scheduled_at: slot.start,
      scheduled_end_at: slot.end,
      priority: false,
      chief_complaint: complaint,
      notes: null,
      queue_date: null,
      queue_number: null,
      checked_in_at: null,
      created_by: g.staff.id,
    });

    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "visit.booking_create",
      entityType: "visits",
      entityId: visitId,
      after: {
        status: "confirmed",
        source: "internal",
        doctor_id: doctorId,
        service_id: serviceId,
        scheduled_at: slot.start,
        scheduled_end_at: slot.end,
      },
    });

    revalidatePath(BOOKING_PATH);
    revalidatePath(PATH);
    return { ok: true, message: "Booking dibuat." };
  } catch (error) {
    if (isSlotConflict(error)) {
      return fail(BOOKING_PATH, {
        ok: false,
        message: "Slot baru saja diambil. Pilih jam lain.",
      });
    }
    console.error("[booking.create]", error);
    return fail(BOOKING_PATH, { ok: false, message: "Gagal membuat booking. Coba lagi." });
  }
}

export async function updateBookingScheduleAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff(BOOKING_ROLES, BOOKING_PATH);
  if ("error" in g) return g.error;

  const visitId = text(formData, "visit_id");
  if (!idSchema.safeParse(visitId).success) {
    return fail(BOOKING_PATH, { ok: false, message: "Booking tidak valid." });
  }

  const date = text(formData, "date");
  const slotStart = text(formData, "slot_start");
  const doctorId = text(formData, "doctor_id");
  const complaint = text(formData, "chief_complaint").trim().slice(0, 300) || null;

  if (!idSchema.safeParse(doctorId).success) {
    return fail(BOOKING_PATH, {
      ok: false,
      message: "Pilih dokter untuk jam tersebut.",
      errors: { doctor_id: ["Dokter wajib dipilih."] },
    });
  }

  const visit = await getVisit(visitId);
  if (!visit) return fail(BOOKING_PATH, { ok: false, message: "Booking tidak ditemukan." });

  if (visit.status !== "booked" && visit.status !== "confirmed") {
    return fail(BOOKING_PATH, {
      ok: false,
      message: "Hanya booking yang belum check-in yang bisa diubah.",
    });
  }

  let slot;
  try {
    assertBookableDate(date);
    if (wibDate(slotStart) !== date) {
      return fail(BOOKING_PATH, { ok: false, message: "Jadwal yang dipilih tidak valid." });
    }
    slot = assertSlotAvailable(
      await loadBookingSlots(date, {
        doctorId: visit.doctor_id,
        scheduledAt: visit.scheduled_at,
      }),
      doctorId,
      slotStart,
    );
  } catch (error) {
    if (error instanceof SchedulingError) {
      return fail(BOOKING_PATH, { ok: false, message: error.message });
    }
    console.error("[booking.reschedule] slot", error);
    return fail(BOOKING_PATH, { ok: false, message: "Gagal memeriksa ketersediaan. Coba lagi." });
  }

  try {
    await updateVisit(visitId, {
      doctor_id: doctorId,
      scheduled_at: slot.start,
      scheduled_end_at: slot.end,
      ...(complaint ? { chief_complaint: complaint } : {}),
    });

    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "visit.reschedule",
      entityType: "visits",
      entityId: visitId,
      before: {
        doctor_id: visit.doctor_id,
        scheduled_at: visit.scheduled_at,
        status: visit.status,
      },
      after: {
        doctor_id: doctorId,
        scheduled_at: slot.start,
        scheduled_end_at: slot.end,
        status: visit.status,
      },
    });

    revalidatePath(BOOKING_PATH);
    revalidatePath(PATH);
    return { ok: true, message: "Jadwal booking diperbarui." };
  } catch (error) {
    if (isSlotConflict(error)) {
      return fail(BOOKING_PATH, {
        ok: false,
        message: "Slot baru saja diambil. Pilih jam lain.",
      });
    }
    console.error("[booking.reschedule]", error);
    return fail(BOOKING_PATH, { ok: false, message: "Gagal mengubah jadwal. Coba lagi." });
  }
}

export async function cancelBookingAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff(BOOKING_ROLES, BOOKING_PATH);
  if ("error" in g) return g.error;

  const visitId = text(formData, "visit_id");
  if (!idSchema.safeParse(visitId).success) {
    return fail(BOOKING_PATH, { ok: false, message: "Booking tidak valid." });
  }

  const visit = await getVisit(visitId);
  if (!visit) return fail(BOOKING_PATH, { ok: false, message: "Booking tidak ditemukan." });

  if (visit.status !== "booked" && visit.status !== "confirmed") {
    return fail(BOOKING_PATH, {
      ok: false,
      message: "Hanya booking yang belum check-in yang bisa dibatalkan.",
    });
  }

  try {
    assertTransition(visit.status as VisitStatus, "cancelled", { priority: visit.priority });
  } catch {
    return fail(BOOKING_PATH, { ok: false, message: "Status booking tidak bisa dibatalkan." });
  }

  const reason = text(formData, "reason").trim().slice(0, 300) || "Dibatalkan staf";

  try {
    await updateVisit(visitId, {
      status: "cancelled",
      cancellation_reason: reason,
    });

    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "visit.cancel_booking",
      entityType: "visits",
      entityId: visitId,
      before: { status: visit.status },
      after: { status: "cancelled", reason },
    });

    revalidatePath(BOOKING_PATH);
    revalidatePath(PATH);
    return { ok: true, message: "Booking dibatalkan." };
  } catch (error) {
    console.error("[booking.cancel]", error);
    return fail(BOOKING_PATH, { ok: false, message: "Gagal membatalkan booking. Coba lagi." });
  }
}