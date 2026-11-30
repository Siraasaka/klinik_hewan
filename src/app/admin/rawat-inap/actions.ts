"use server";

import { revalidatePath } from "next/cache";
import { fail, fieldErrors, guardStaff, isDuplicate, text, type FormState } from "@/lib/action";
import { writeAudit } from "@/lib/auth/audit";
import { dischargeStay, insertBoarding, insertBoardingNote, insertKennel, updateKennel } from "@/lib/db/boarding";
import { assertVisitTransferable, closeTransferredVisit } from "@/lib/db/queue";
import {
  boardingNoteSchema,
  boardingStaySchema,
  dischargeStaySchema,
  kennelSchema,
  kennelUpdateSchema,
  BoardingError,
} from "@/lib/domain/boarding";
import { serviceModule } from "@/lib/domain/visit-transfer";

const path = "/admin/rawat-inap";

const clinicalRoles = ["admin", "vet", "paramedic"] as const;
const operationalRoles = ["admin", "receptionist", "vet", "paramedic"] as const;
const kennelRoles = ["admin"] as const;

function kennelFields(formData: FormData) {
  return {
    code: text(formData, "code"),
    kind: text(formData, "kind"),
    size_label: text(formData, "size_label"),
    daily_rate: text(formData, "daily_rate"),
    capacity: text(formData, "capacity"),
    active: text(formData, "active") === "true",
  };
}

export async function createStay(_prev: FormState, formData: FormData): Promise<FormState> {
  const g = await guardStaff([...operationalRoles], path);
  if ("error" in g) return g.error;

  const parsed = boardingStaySchema.safeParse({
    pet_id: text(formData, "pet_id"),
    visit_id: text(formData, "visit_id"),
    kennel_id: text(formData, "kennel_id"),
    kind: text(formData, "kind"),
    admitted_on: text(formData, "admitted_on"),
    daily_rate: text(formData, "daily_rate"),
    notes: text(formData, "notes"),
  });
  if (!parsed.success) {
    return fail(path, {
      ok: false,
      message: "Periksa data hunian.",
      errors: fieldErrors(parsed.error),
    });
  }

  const target = serviceModule(parsed.data.kind === "penitipan" ? "penitipan" : "rawat_inap")!;
  if (parsed.data.visit_id) {
    try {
      await assertVisitTransferable(parsed.data.visit_id, target);
    } catch (error) {
      return fail(path, { ok: false, message: (error as Error).message });
    }
  }

  try {
    const result = await insertBoarding(parsed.data, g.staff.id);
    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "boarding.create",
      entityType: "boarding_stays",
      entityId: result.id,
      after: result,
    });

    const closed = parsed.data.visit_id
      ? await closeTransferredVisit(parsed.data.visit_id, target)
      : null;
    if (parsed.data.visit_id && closed) {
      await writeAudit({
        actorId: g.staff.id,
        actorRole: g.staff.role,
        action: "visit.transfer",
        entityType: "visits",
        entityId: parsed.data.visit_id,
        before: { status: closed.from },
        after: { status: "cancelled", reason: closed.reason, module: target.label },
      });
    }
  } catch (error) {
    console.error("[boarding.create]", error);
    if (error instanceof BoardingError) return fail(path, { ok: false, message: error.message });
    if (isDuplicate(error)) {
      return fail(path, { ok: false, message: "Kandang sudah terisi. Pilih kandang lain." });
    }
    return fail(path, { ok: false, message: "Gagal membuat hunian. Coba lagi." });
  }

  revalidatePath(path);
  revalidatePath("/admin/antrean");
  return { ok: true, message: "Hunian berhasil dicatat." };
}

export async function createDailyNote(_prev: FormState, formData: FormData): Promise<FormState> {
  const g = await guardStaff([...clinicalRoles], path);
  if ("error" in g) return g.error;

  const parsed = boardingNoteSchema.safeParse({
    stay_id: text(formData, "stay_id"),
    kind: text(formData, "kind"),
    body: text(formData, "body"),
  });
  if (!parsed.success) {
    return fail(path, {
      ok: false,
      message: "Periksa catatan harian.",
      errors: fieldErrors(parsed.error),
    });
  }

  try {
    const result = await insertBoardingNote(parsed.data, g.staff.id);
    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "boarding.daily_note.create",
      entityType: "boarding_logs",
      entityId: result.id,
      after: result,
    });
  } catch (error) {
    console.error("[boarding.daily_note.create]", error);
    if (error instanceof BoardingError) return fail(path, { ok: false, message: error.message });
    return fail(path, { ok: false, message: "Gagal menyimpan catatan. Coba lagi." });
  }

  revalidatePath(path);
  return { ok: true, message: "Catatan harian tersimpan." };
}

export async function dischargeStayAction(_prev: FormState, formData: FormData): Promise<FormState> {  const g = await guardStaff([...operationalRoles], path);
  if ("error" in g) return g.error;

  const parsed = dischargeStaySchema.safeParse({
    stay_id: text(formData, "stay_id"),
    discharged_on: text(formData, "discharged_on"),
  });
  if (!parsed.success) {
    return fail(path, {
      ok: false,
      message: "Periksa tanggal pulang.",
      errors: fieldErrors(parsed.error),
    });
  }

  try {
    const result = await dischargeStay(parsed.data.stay_id, parsed.data.discharged_on);
    if (!result) return fail(path, { ok: false, message: "Hunian sudah tidak aktif." });
    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "boarding.discharge",
      entityType: "boarding_stays",
      entityId: result.id,
      before: { status: "active" },
      after: result,
    });
  } catch (error) {
    console.error("[boarding.discharge]", error);
    return fail(path, { ok: false, message: "Gagal menandai pulang. Coba lagi." });
  }

  revalidatePath(path);
  return { ok: true, message: "Hunian ditandai pulang." };
}

export async function createKennelAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const g = await guardStaff([...kennelRoles], path);
  if ("error" in g) return g.error;

  const parsed = kennelSchema.safeParse(kennelFields(formData));
  if (!parsed.success) {
    return fail(path, {
      ok: false,
      message: "Periksa data kandang.",
      errors: fieldErrors(parsed.error),
    });
  }

  try {
    const result = await insertKennel(parsed.data);
    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "kennel.create",
      entityType: "kennels",
      entityId: result.id,
      after: result,
    });
  } catch (error) {
    console.error("[kennel.create]", error);
    if (isDuplicate(error)) return fail(path, { ok: false, message: "Kode kandang sudah dipakai." });
    return fail(path, { ok: false, message: "Gagal menambah kandang. Coba lagi." });
  }

  revalidatePath(path);
  return { ok: true, message: "Kandang berhasil ditambahkan." };
}

export async function updateKennelAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const g = await guardStaff([...kennelRoles], path);
  if ("error" in g) return g.error;

  const parsed = kennelUpdateSchema.safeParse({
    id: text(formData, "id"),
    ...kennelFields(formData),
  });
  if (!parsed.success) {
    return fail(path, {
      ok: false,
      message: "Periksa data kandang.",
      errors: fieldErrors(parsed.error),
    });
  }

  try {
    const result = await updateKennel(parsed.data);
    if (!result) return fail(path, { ok: false, message: "Kandang tidak ditemukan." });
    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "kennel.update",
      entityType: "kennels",
      entityId: result.id,
      after: result,
    });
  } catch (error) {
    console.error("[kennel.update]", error);
    if (isDuplicate(error)) return fail(path, { ok: false, message: "Kode kandang sudah dipakai." });
    return fail(path, { ok: false, message: "Gagal mengubah kandang. Coba lagi." });
  }

  revalidatePath(path);
  return { ok: true, message: "Kandang berhasil diubah." };
}
