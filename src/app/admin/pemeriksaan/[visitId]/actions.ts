"use server";

import { revalidatePath } from "next/cache";
import { fieldErrors, type FormState, guardStaff } from "@/lib/action";
import { writeAudit } from "@/lib/auth/audit";
import { getPetById } from "@/lib/db/patients";
import { listServices } from "@/lib/db/public-booking";
import { getVisit, insertVisit, insertVitals, updateVisit } from "@/lib/db/queue";
import { todayWib } from "@/lib/domain/scheduling";
import { quickVitalsSchema } from "@/lib/domain/queue";
import { flowPath, followUpSchedule, followUpSchema, type FlowTarget } from "@/lib/domain/visit-flow";
import type { VisitStatus } from "@/lib/domain/visit-status";
import { checkInAction, transitionVisitAction } from "../../antrean/actions";

const ALL_STAFF = ["admin", "receptionist", "vet", "paramedic"] as const;
const CLINICAL = ["admin", "vet", "paramedic"] as const;
const IDLE: FormState = { ok: false };
const ACTIVE: readonly VisitStatus[] = ["checked_in", "triaged", "in_exam", "treatment", "awaiting_payment"];

function path(visitId: string) {
  return `/admin/pemeriksaan/${visitId}`;
}

/**
 * Tombol Mulai/Selesai: jalankan langkah status satu per satu lewat aksi antrean
 * yang sudah ada (check-in memberi nomor antrean, transisi lain divalidasi state
 * machine + peran). Berhenti di langkah pertama yang ditolak.
 */
export async function advanceVisitAction(visitId: string, target: FlowTarget): Promise<FormState> {
  const g = await guardStaff([...ALL_STAFF], path(visitId));
  if ("error" in g) return g.error;
  const visit = await getVisit(visitId);
  if (!visit) return { ok: false, message: "Kunjungan tidak ditemukan." };

  const steps = flowPath(visit.status as VisitStatus, target);
  if (steps.length === 0) return { ok: false, message: "Status kunjungan ini tidak bisa diubah dari sini." };

  for (const to of steps) {
    const fd = new FormData();
    fd.set("visit_id", visitId);
    let res: FormState;
    if (to === "checked_in") {
      fd.set("mode", "booking");
      res = await checkInAction(IDLE, fd);
    } else {
      fd.set("to", to);
      res = await transitionVisitAction(IDLE, fd);
    }
    if (!res.ok) {
      revalidatePath(path(visitId));
      return res;
    }
  }
  revalidatePath(path(visitId));
  revalidatePath("/admin");
  return { ok: true };
}

/** Berat & suhu cepat. Berat otomatis masuk riwayat (trigger 0059). */
export async function saveQuickVitalsAction(visitId: string, formData: FormData): Promise<FormState> {
  const g = await guardStaff([...CLINICAL], path(visitId));
  if ("error" in g) return g.error;
  const parsed = quickVitalsSchema.safeParse({
    weight_kg: String(formData.get("weight_kg") ?? ""),
    temperature_c: String(formData.get("temperature_c") ?? ""),
  });
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };

  const visit = await getVisit(visitId);
  if (!visit) return { ok: false, message: "Kunjungan tidak ditemukan." };
  if (!ACTIVE.includes(visit.status as VisitStatus)) {
    return { ok: false, message: "Klik Mulai dulu sebelum mengisi berat dan suhu." };
  }

  try {
    const id = await insertVitals({
      visit_id: visitId,
      pet_id: visit.pet_id,
      weight_kg: parsed.data.weight_kg,
      temperature_c: parsed.data.temperature_c,
      heart_rate: null,
      respiratory_rate: null,
      body_condition_score: null,
      mucous_membrane: null,
      capillary_refill_time: null,
      pain_score: null,
      notes: null,
      recorded_by: g.staff.id,
    });
    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "vitals.record",
      entityType: "vitals",
      entityId: id,
      after: { visit_id: visitId, quick: true },
    });
  } catch (error) {
    console.error("[vitals.quick]", error);
    return { ok: false, message: "Gagal menyimpan. Coba lagi." };
  }
  revalidatePath(path(visitId));
  return { ok: true };
}

/** Pesan untuk resepsionis (catatan operasional, bukan rekam medis). */
export async function saveReceptionNoteAction(visitId: string, note: string): Promise<FormState> {
  const g = await guardStaff([...ALL_STAFF], path(visitId));
  if ("error" in g) return g.error;
  const value = note.trim().slice(0, 500) || null;
  try {
    await updateVisit(visitId, { reception_note: value });
  } catch (error) {
    console.error("[visit.reception_note]", error);
    return { ok: false, message: "Gagal menyimpan pesan." };
  }
  revalidatePath(path(visitId));
  return { ok: true };
}

/**
 * Booking lanjutan: kunjungan baru berstatus confirmed + jadwal, untuk hewan
 * milik klien yang sama. Masuk kalender beranda dan pengingat WA H-1.
 */
export async function createFollowUpAction(visitId: string, formData: FormData): Promise<FormState> {
  const g = await guardStaff([...ALL_STAFF], path(visitId));
  if ("error" in g) return g.error;
  const parsed = followUpSchema.safeParse(Object.fromEntries(["pet_id", "service_id", "doctor_id", "date", "time", "reason", "notes"].map((k) => [k, String(formData.get(k) ?? "")])));
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  const input = parsed.data;

  const [visit, pet, services] = await Promise.all([getVisit(visitId), getPetById(input.pet_id), listServices()]);
  const source = visit ? await getPetById(visit.pet_id) : null;
  if (!visit || !pet || !source || pet.client_id !== source.client_id) {
    return { ok: false, message: "Hewan tidak cocok dengan pemilik kunjungan ini." };
  }
  const service = services.find((s) => s.id === input.service_id);
  if (!service) return { ok: false, errors: { service_id: ["Layanan tidak aktif."] } };

  let schedule: { scheduled_at: string; scheduled_end_at: string };
  try {
    schedule = followUpSchedule(input, todayWib(), service.duration_minutes);
  } catch {
    return { ok: false, errors: { date: ["Tanggal sudah lewat."] } };
  }

  try {
    const id = await insertVisit({
      pet_id: pet.id,
      client_id: pet.client_id,
      doctor_id: input.doctor_id,
      service_id: service.id,
      source: "internal",
      status: "confirmed",
      ...schedule,
      priority: false,
      chief_complaint: input.reason,
      notes: input.notes,
      queue_date: null,
      queue_number: null,
      checked_in_at: null,
      created_by: g.staff.id,
    });
    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "visit.follow_up",
      entityType: "visits",
      entityId: id,
      after: { from_visit: visitId, scheduled_at: schedule.scheduled_at, service_id: service.id },
    });
  } catch (error) {
    console.error("[visit.follow_up]", error);
    return { ok: false, message: "Gagal membuat booking. Coba lagi." };
  }
  revalidatePath("/admin");
  revalidatePath(path(visitId));
  return { ok: true, message: "Booking lanjutan dibuat." };
}
