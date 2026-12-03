"use server";

import { revalidatePath } from "next/cache";
import { fail, fieldErrors, guardStaff, text, type FormState } from "@/lib/action";
import { writeAudit } from "@/lib/auth/audit";
import { assertVisitTransferable, completeTransferredVisit } from "@/lib/db/queue";
import { insertVaccination } from "@/lib/db/vaccinations";
import { idSchema } from "@/lib/domain/patient";
import { vaccinationSchema, vaccinationDate } from "@/lib/domain/vaccination";
import { serviceModule } from "@/lib/domain/visit-transfer";

export async function createVaccinationAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const path = "/admin/vaksinasi";
  const g = await guardStaff(["admin", "vet", "paramedic"], path);
  if ("error" in g) return g.error;
  const parsed = vaccinationSchema.safeParse({ pet_id: text(formData, "pet_id"), program_id: text(formData, "program_id"), administered_on: text(formData, "administered_on"), batch_id: text(formData, "batch_id"), certificate_number: text(formData, "certificate_number"), notes: text(formData, "notes") });
  if (!parsed.success) return fail(path, { ok: false, message: "Periksa kembali data vaksin.", errors: fieldErrors(parsed.error) });

  const visitId = text(formData, "visit_id");
  const transfer = idSchema.safeParse(visitId).success ? visitId : null;
  const target = serviceModule("vaksin")!;
  if (transfer) {
    try {
      await assertVisitTransferable(transfer, target);
    } catch (error) {
      return fail(path, { ok: false, message: (error as Error).message });
    }
  }

  try {
    vaccinationDate(parsed.data.administered_on);
    const result = await insertVaccination({ ...parsed.data, visit_id: transfer }, g.staff.id);
    await writeAudit({ actorId: g.staff.id, actorRole: g.staff.role, action: "vaccination.create", entityType: "vaccinations", entityId: result.id, after: result });

    const completed = transfer ? await completeTransferredVisit(transfer, target) : null;
    if (transfer && completed) {
      await writeAudit({ actorId: g.staff.id, actorRole: g.staff.role, action: "visit.transition", entityType: "visits", entityId: transfer, before: { status: completed.from }, after: { status: "awaiting_payment", reason: completed.reason, module: target.label } });
    }
  } catch (error) {
    console.error("[vaccination.create]", error);
    return fail(path, { ok: false, message: "Gagal mencatat vaksin. Coba lagi." });
  }
  revalidatePath(path);
  revalidatePath("/admin/antrean");
  return { ok: true, message: "Vaksin berhasil dicatat." };
}
