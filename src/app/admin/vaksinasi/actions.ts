"use server";

import { revalidatePath } from "next/cache";
import { fail, fieldErrors, guardStaff, text, type FormState } from "@/lib/action";
import { writeAudit } from "@/lib/auth/audit";
import { insertVaccination } from "@/lib/db/vaccinations";
import { vaccinationSchema, vaccinationDate } from "@/lib/domain/vaccination";

export async function createVaccinationAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const path = "/admin/vaksinasi";
  const g = await guardStaff(["owner", "admin", "vet", "paramedic"], path);
  if ("error" in g) return g.error;
  const parsed = vaccinationSchema.safeParse({ pet_id: text(formData, "pet_id"), program_id: text(formData, "program_id"), administered_on: text(formData, "administered_on"), batch_id: text(formData, "batch_id"), certificate_number: text(formData, "certificate_number"), notes: text(formData, "notes") });
  if (!parsed.success) return fail(path, { ok: false, message: "Periksa kembali data vaksin.", errors: fieldErrors(parsed.error) });
  try {
    vaccinationDate(parsed.data.administered_on);
    const result = await insertVaccination(parsed.data, g.staff.id);
    await writeAudit({ actorId: g.staff.id, actorRole: g.staff.role, action: "vaccination.create", entityType: "vaccinations", entityId: result.id, after: result });
  } catch (error) {
    console.error("[vaccination.create]", error);
    return fail(path, { ok: false, message: "Gagal mencatat vaksin. Coba lagi." });
  }
  revalidatePath(path);
  return { ok: true, message: "Vaksin berhasil dicatat." };
}
