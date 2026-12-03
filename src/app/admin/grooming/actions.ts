"use server";

import { revalidatePath } from "next/cache";
import { fail, fieldErrors, guardStaff, text, type FormState } from "@/lib/action";
import { writeAudit } from "@/lib/auth/audit";
import {
  getGroomingStatus,
  insertGroomingBooking,
  transitionGroomingBooking,
} from "@/lib/db/grooming";
import {
  assertVisitTransferable,
  completeTransferredVisit,
  markTransferredVisit,
} from "@/lib/db/queue";
import { idSchema } from "@/lib/domain/patient";
import { serviceModule } from "@/lib/domain/visit-transfer";
import {
  GroomingError,
  assertGroomingTransition,
  groomingBookingSchema,
  groomingStatusSchema,
} from "@/lib/domain/grooming";

const path = "/admin/grooming";

/** Sama dengan policy `grooming_write` di 0008 (dokter hanya membaca). */
const writeRoles = ["admin", "receptionist", "paramedic"] as const;

export async function createGroomingBookingAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff([...writeRoles], path);
  if ("error" in g) return g.error;

  const parsed = groomingBookingSchema.safeParse({
    pet_id: text(formData, "pet_id"),
    service_id: text(formData, "service_id"),
    groomer_id: text(formData, "groomer_id"),
    scheduled_at: text(formData, "scheduled_at"),
    price: text(formData, "price"),
    notes: text(formData, "notes"),
  });
  if (!parsed.success) {
    return fail(path, {
      ok: false,
      message: "Periksa data jadwal grooming.",
      errors: fieldErrors(parsed.error),
    });
  }

  const visitId = text(formData, "visit_id");
  const transfer = idSchema.safeParse(visitId).success ? visitId : null;
  const target = serviceModule("grooming")!;
  if (transfer) {
    try {
      await assertVisitTransferable(transfer, target);
    } catch (error) {
      return fail(path, { ok: false, message: (error as Error).message });
    }
  }

  try {
    const result = await insertGroomingBooking(parsed.data, g.staff.id, transfer);
    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "grooming.create",
      entityType: "grooming_bookings",
      entityId: result.id,
      after: result,
    });

    const moved = transfer ? await markTransferredVisit(transfer, target) : null;
    if (transfer && moved) {
      await writeAudit({
        actorId: g.staff.id,
        actorRole: g.staff.role,
        action: "visit.transfer",
        entityType: "visits",
        entityId: transfer,
        before: { status: moved.from },
        after: { transferred_to: target.label, reason: moved.reason, module: target.label },
      });
    }
  } catch (error) {
    console.error("[grooming.create]", error);
    if (error instanceof GroomingError) return fail(path, { ok: false, message: error.message });
    return fail(path, { ok: false, message: "Gagal menyimpan jadwal grooming. Coba lagi." });
  }

  revalidatePath(path);
  revalidatePath("/admin/antrean");
  return { ok: true, message: "Jadwal grooming tersimpan." };
}

export async function updateGroomingStatusAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff([...writeRoles], path);
  if ("error" in g) return g.error;
  const target = serviceModule("grooming")!;

  const parsed = groomingStatusSchema.safeParse({
    booking_id: text(formData, "booking_id"),
    status: text(formData, "status"),
  });
  if (!parsed.success) {
    return fail(path, {
      ok: false,
      message: "Periksa status grooming.",
      errors: fieldErrors(parsed.error),
    });
  }

  try {
    const current = await getGroomingStatus(parsed.data.booking_id);
    if (!current) return fail(path, { ok: false, message: "Jadwal grooming tidak ditemukan." });
    assertGroomingTransition(current.status, parsed.data.status);

    const result = await transitionGroomingBooking(
      parsed.data.booking_id,
      current.status,
      parsed.data.status,
    );
    if (!result) {
      return fail(path, {
        ok: false,
        message: "Status jadwal sudah berubah. Muat ulang halaman lalu coba lagi.",
      });
    }

    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "grooming.status",
      entityType: "grooming_bookings",
      entityId: result.id,
      before: { status: current.status },
      after: result,
    });

    if (parsed.data.status === "done" && result.visit_id) {
      const completed = await completeTransferredVisit(result.visit_id, target);
      if (completed) {
        await writeAudit({
          actorId: g.staff.id,
          actorRole: g.staff.role,
          action: "visit.transition",
          entityType: "visits",
          entityId: result.visit_id,
          before: { status: completed.from },
          after: { status: "awaiting_payment", reason: completed.reason, module: target.label },
        });
      }
    }
  } catch (error) {
    console.error("[grooming.status]", error);
    if (error instanceof GroomingError) return fail(path, { ok: false, message: error.message });
    return fail(path, { ok: false, message: "Gagal mengubah status grooming. Coba lagi." });
  }

  revalidatePath(path);
  return { ok: true, message: "Status grooming diperbarui." };
}
