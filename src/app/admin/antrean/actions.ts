"use server";

import { revalidatePath } from "next/cache";
import { fail, fieldErrors, type FormState, guardStaff, text } from "@/lib/action";
import { writeAudit } from "@/lib/auth/audit";
import { getActiveInvoiceByVisit } from "@/lib/db/billing";
import { getPetById } from "@/lib/db/patients";
import {
  assignQueueNumber,
  createWalkInVisit,
  getVisit,
  insertVitals,
  updateVisit,
} from "@/lib/db/queue";
import {
  assertPetBelongsToOwner,
  idSchema,
  PatientError,
} from "@/lib/domain/patient";
import {
  assertPriorityRequired,
  QueueError,
  requiredRoles,
  triageSchema,
} from "@/lib/domain/queue";
import { todayWib } from "@/lib/domain/scheduling";
import {
  assertTransition,
  type VisitStatus,
} from "@/lib/domain/visit-status";
import type { StaffRole } from "@/lib/nav";

const PATH = "/admin/antrean";

/** Resepsionis menerima & memanggil; dokter/paramedis menangani klinis. */
const INTAKE_ROLES: StaffRole[] = ["owner", "admin", "receptionist"];
const CLINICAL_ROLES: StaffRole[] = ["owner", "admin", "vet", "paramedic"];

function optionalUuid(value: string): string | null {
  return value && idSchema.safeParse(value).success ? value : null;
}

/**
 * Check-in: membuat kunjungan walk-in baru ATAU mengubah kunjungan booking
 * yang sudah `confirmed` menjadi `checked_in`. Nomor antrean diberikan di
 * sini. Validasi transisi memakai state machine, bukan logika UI.
 */
export async function checkInAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff(INTAKE_ROLES, PATH);
  if ("error" in g) return g.error;

  const mode = text(formData, "mode");
  const complaint = text(formData, "chief_complaint").trim().slice(0, 300) || null;
  const priority = text(formData, "priority") === "true";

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

    try {
      assertTransition(visit.status as VisitStatus, "checked_in", { priority: visit.priority });
    } catch {
      return fail(PATH, {
        ok: false,
        message: "Kunjungan ini sudah check-in atau statusnya tidak memungkinkan.",
      });
    }

    const queueDate = todayWib();
    try {
      const number = await assignQueueNumber(visitId, queueDate);
      await updateVisit(visitId, {
        status: "checked_in",
        checked_in_at: new Date().toISOString(),
        priority: priority || visit.priority,
        ...(complaint ? { chief_complaint: complaint } : {}),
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

  // Walk-in
  const [ownerId = "", petId = ""] = text(formData, "pair").split("|");
  const doctorId = optionalUuid(text(formData, "doctor_id"));

  if (!idSchema.safeParse(ownerId).success || !idSchema.safeParse(petId).success) {
    return fail(PATH, { ok: false, message: "Pilih pemilik dan hewan lebih dulu." });
  }

  let pet;
  try {
    pet = await getPetById(petId);
    if (!pet) return fail(PATH, { ok: false, message: "Hewan tidak ditemukan." });
    assertPetBelongsToOwner(pet.owner_id, ownerId);
  } catch (error) {
    if (error instanceof PatientError) return fail(PATH, { ok: false, message: error.message });
    console.error("[visit.create] pet", error);
    return fail(PATH, { ok: false, message: "Gagal memeriksa data hewan. Coba lagi." });
  }

  try {
    const visitId = await createWalkInVisit({
      pet_id: petId,
      owner_id: ownerId,
      doctor_id: doctorId,
      service_id: null,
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
      after: { source: "walk_in", priority, chief_complaint: complaint },
    });

    revalidatePath(PATH);
    return { ok: true, message: "Pasien masuk antrean." };
  } catch (error) {
    console.error("[visit.create]", error);
    return fail(PATH, { ok: false, message: "Gagal membuat kunjungan. Coba lagi." });
  }
}

/**
 * Triase: simpan tanda vital lalu pindahkan status checked_in → triaged.
 * Hanya dokter/paramedis.
 */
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

/** Transisi status lain (panggil, periksa, tindakan, bayar, selesai, batal). */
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

  // "Lunas" bukan aksi manual: invoice harus sudah lunas lewat pembayaran di Kasir.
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
    return { ok: true, message: "Status kunjungan diperbarui." };
  } catch (error) {
    console.error("[visit.transition]", error);
    return fail(PATH, { ok: false, message: "Gagal mengubah status. Coba lagi." });
  }
}