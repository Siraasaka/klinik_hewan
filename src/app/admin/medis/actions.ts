"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { fail, fieldErrors, type FormState, guardStaff, text } from "@/lib/action";
import { writeAudit } from "@/lib/auth/audit";
import {
  getActiveAllergies,
  getMedicalRecord,
  getVisitForMedicalRecord,
  insertDiagnosis,
  insertMedicalRecord,
  insertTreatment,
} from "@/lib/db/medical-records";
import {
  archiveAttachment,
  getAttachment,
  insertAttachment,
} from "@/lib/db/medical-record-attachments";
import {
  dispensePrescription,
  getPetForPrescription,
  getPrescription,
  getPrescriptionItem,
  getVisitForPrescription,
  insertPrescription,
  insertPrescriptionItem,
  listActiveDrugs,
  listPrescriptionItems,
  updatePrescriptionItem,
  updatePrescriptionStatus,
} from "@/lib/db/prescriptions";
import { idSchema } from "@/lib/domain/patient";
import {
  assertCanSupersede,
  assertVisitForMedicalRecord,
  diagnosisSchema,
  findAllergyConflicts,
  MedicalRecordError,
  soapSchema,
  treatmentSchema,
} from "@/lib/domain/medical-record";
import {
  ATTACHMENT_MAX_BATCH_BYTES,
  assertAttachmentFile,
  attachmentFileName,
  attachmentStoragePath,
  AttachmentError,
  canAttachDuringVisit,
  canDownloadAttachment,
} from "@/lib/domain/medical-record-attachment";
import {
  assertAllItemsApproved,
  assertCanDispense,
  assertPrescriptionDispensable,
  assertPrescriptionNotEmpty,
  assertPrescriptionTransition,
  assertVisitForPrescription,
  findDrugAllergyConflicts,
  PrescriptionError,
  prescriptionItemDraftSchema,
  type PrescriptionItemDraftInput,
} from "@/lib/domain/prescription";

const PATH = "/admin/pemeriksaan";

/**
 * Buat rekam medis baru (atau revisi).
 * Dokter & admin — guard peran ini sejalan dengan policy RLS `medical_records_write`.
 * Status kunjungan harus memungkinkan. Append-only: revisi = baris baru dengan supersedes_id.
 */
export async function createMedicalRecordAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff(["vet", "admin"], PATH);
  if ("error" in g) return g.error;

  const visitId = text(formData, "visit_id");
  if (!idSchema.safeParse(visitId).success) {
    return fail(PATH, { ok: false, message: "Kunjungan tidak valid." });
  }

  const supersedesId = text(formData, "supersedes_id") || null;

  const parsed = soapSchema.safeParse({
    subjective: text(formData, "subjective"),
    objective: text(formData, "objective"),
    assessment: text(formData, "assessment"),
    plan: text(formData, "plan"),
    follow_up_on: text(formData, "follow_up_on"),
  });

  if (!parsed.success) {
    return fail(PATH, {
      ok: false,
      message: "Periksa kembali isi SOAP.",
      errors: fieldErrors(parsed.error),
    });
  }

  const visit = await getVisitForMedicalRecord(visitId);
  if (!visit) return fail(PATH, { ok: false, message: "Kunjungan tidak ditemukan." });

  try {
    assertVisitForMedicalRecord(visit.status);
  } catch (error) {
    if (error instanceof MedicalRecordError) return fail(PATH, { ok: false, message: error.message });
    throw error;
  }

  let existingRecord: { id: string; superseded_at: string | null } | null = null;
  if (supersedesId) {
    existingRecord = await getMedicalRecord(supersedesId);
  }

  try {
    assertCanSupersede(supersedesId, existingRecord);
  } catch (error) {
    if (error instanceof MedicalRecordError) return fail(PATH, { ok: false, message: error.message });
    throw error;
  }

  const soap = parsed.data;
  try {
    const recordId = await insertMedicalRecord({
      visit_id: visitId,
      pet_id: visit.pet_id,
      author_id: g.staff.id,
      subjective: soap.subjective,
      objective: soap.objective,
      assessment: soap.assessment,
      plan: soap.plan,
      follow_up_on: soap.follow_up_on,
      supersedes_id: supersedesId,
    });

    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: supersedesId ? "medical_record.supersede" : "medical_record.create",
      entityType: "medical_records",
      entityId: recordId,
      before: supersedesId ? { supersedes_id: supersedesId } : undefined,
      after: {
        visit_id: visitId,
        supersedes_id: supersedesId,
        has_subjective: !!soap.subjective,
        has_objective: !!soap.objective,
        has_assessment: !!soap.assessment,
        has_plan: !!soap.plan,
        follow_up_on: soap.follow_up_on,
      },
    });

    revalidatePath(PATH, "layout");
    return {
      ok: true,
      message: supersedesId ? "Revisi rekam medis disimpan." : "Rekam medis disimpan.",
    };
  } catch (error) {
    console.error("[medical_record.create]", error);
    return fail(PATH, { ok: false, message: "Gagal menyimpan rekam medis. Coba lagi." });
  }
}

const ARCHIVE_PATH = "/admin/medis";

/**
 * Ubah rekam medis dari menu Rekam medis: simpan sebagai versi baru
 * (supersedes_id) dengan catatan perubahan wajib. Versi lama tetap utuh.
 */
export async function amendMedicalRecordAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff(["vet", "admin"], ARCHIVE_PATH);
  if ("error" in g) return g.error;

  const recordId = text(formData, "record_id");
  const changeNote = text(formData, "change_note").trim();
  if (!idSchema.safeParse(recordId).success) return { ok: false, message: "Rekam medis tidak valid." };
  if (!changeNote) return { ok: false, message: "Tulis catatan perubahan.", errors: { change_note: ["Wajib diisi."] } };

  const parsed = soapSchema.safeParse({
    subjective: text(formData, "subjective"),
    objective: text(formData, "objective"),
    assessment: text(formData, "assessment"),
    plan: text(formData, "plan"),
    follow_up_on: text(formData, "follow_up_on"),
  });
  if (!parsed.success) {
    return { ok: false, message: "Periksa kembali isian.", errors: fieldErrors(parsed.error) };
  }

  const record = await getMedicalRecord(recordId);
  if (!record) return { ok: false, message: "Rekam medis tidak ditemukan." };
  if (record.archived_at) return { ok: false, message: "Rekam medis ini diarsipkan; pulihkan dulu." };
  if (record.superseded_at) return { ok: false, message: "Sudah ada versi lebih baru. Muat ulang halaman." };

  const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.name !== "");
  try {
    for (const file of files) {
      assertAttachmentFile({ name: file.name, type: file.type, size: file.size });
    }
  } catch (error) {
    if (error instanceof AttachmentError) return { ok: false, message: error.message };
    throw error;
  }
  if (files.reduce((total, file) => total + file.size, 0) > ATTACHMENT_MAX_BATCH_BYTES) {
    return { ok: false, message: "Total lampiran maksimal 10 MB per simpan." };
  }

  // Versi baru harus ada dulu: policy storage mensyaratkan record id di path.
  const newId = crypto.randomUUID();
  try {
    await insertMedicalRecord({
      id: newId,
      visit_id: record.visit_id,
      pet_id: record.pet_id,
      author_id: g.staff.id,
      ...parsed.data,
      supersedes_id: record.id,
      change_note: changeNote,
    });
  } catch (error) {
    console.error("[medical_record.amend]", error);
    return { ok: false, message: "Gagal menyimpan perubahan. Coba lagi." };
  }

  let attachmentFailed = false;
  for (const file of files) {
    const fileName = attachmentFileName(file.name);
    try {
      const storagePath = attachmentStoragePath(newId, file.type);
      await putAttachmentFile(storagePath, file);
      const attachmentId = await insertAttachment({
        medical_record_id: newId,
        file_name: fileName,
        mime_type: file.type,
        size_bytes: file.size,
        storage_path: storagePath,
        uploaded_by: g.staff.id,
      });
      await writeAudit({
        actorId: g.staff.id,
        actorRole: g.staff.role,
        action: "medical_record.attachment_add",
        entityType: "medical_record_attachments",
        entityId: attachmentId,
        after: {
          medical_record_id: newId,
          file_name: fileName,
          mime_type: file.type,
          size_bytes: file.size,
        },
      });
    } catch (error) {
      attachmentFailed = true;
      console.error("[medical_record.amend.attachment_add]", fileName, error);
    }
  }

  await writeAudit({
    actorId: g.staff.id,
    actorRole: g.staff.role,
    action: "medical_record.amend",
    entityType: "medical_records",
    entityId: newId,
    before: { id: record.id },
    after: { supersedes_id: record.id, change_note: changeNote },
  });

  revalidatePath(ARCHIVE_PATH, "layout");
  redirect(`${ARCHIVE_PATH}/${newId}${attachmentFailed ? "?lampiran=gagal" : ""}`);
}

/** Arsipkan (soft delete) versi terbaru rekam medis. Hanya admin; alasan wajib. */
export async function archiveMedicalRecordAction(recordId: string, formData: FormData): Promise<void> {
  const g = await guardStaff(["admin"], ARCHIVE_PATH);
  if ("error" in g) return;
  const reason = text(formData, "reason").trim();
  if (!idSchema.safeParse(recordId).success || !reason) return;

  const supabase = await getSupabaseServerClient();
  const { error } = await supabase.rpc("archive_medical_record", { p_id: recordId, p_reason: reason });
  if (error) throw new Error(`Gagal mengarsipkan rekam medis: ${error.message}`);

  await writeAudit({
    actorId: g.staff.id,
    actorRole: g.staff.role,
    action: "medical_record.archive",
    entityType: "medical_records",
    entityId: recordId,
    after: { reason },
  });

  revalidatePath(ARCHIVE_PATH, "layout");
  redirect(ARCHIVE_PATH);
}

/** Pulihkan rekam medis dari arsip. Hanya admin. */
export async function restoreMedicalRecordAction(recordId: string): Promise<void> {
  const g = await guardStaff(["admin"], ARCHIVE_PATH);
  if ("error" in g) return;
  if (!idSchema.safeParse(recordId).success) return;

  const supabase = await getSupabaseServerClient();
  const { error } = await supabase.rpc("restore_medical_record", { p_id: recordId });
  if (error) throw new Error(`Gagal memulihkan rekam medis: ${error.message}`);

  await writeAudit({
    actorId: g.staff.id,
    actorRole: g.staff.role,
    action: "medical_record.restore",
    entityType: "medical_records",
    entityId: recordId,
  });

  revalidatePath(ARCHIVE_PATH, "layout");
}

/**
 * Tambah diagnosis ke rekam medis.
 * Dokter & admin — sejalan dengan policy RLS `diagnoses_insert`.
 */
export async function createDiagnosisAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff(["vet", "admin"], PATH);
  if ("error" in g) return g.error;

  const medicalRecordId = text(formData, "medical_record_id");
  if (!idSchema.safeParse(medicalRecordId).success) {
    return fail(PATH, { ok: false, message: "Rekam medis tidak valid." });
  }

  const record = await getMedicalRecord(medicalRecordId);
  if (!record) return fail(PATH, { ok: false, message: "Rekam medis tidak ditemukan." });

  const parsed = diagnosisSchema.safeParse({
    code: text(formData, "code"),
    name: text(formData, "name"),
    is_primary: text(formData, "is_primary") === "true",
    notes: text(formData, "notes"),
  });

  if (!parsed.success) {
    return fail(PATH, {
      ok: false,
      message: "Periksa kembali diagnosis.",
      errors: fieldErrors(parsed.error),
    });
  }

  try {
    const diagnosisId = await insertDiagnosis({
      medical_record_id: medicalRecordId,
      ...parsed.data,
    });

    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "diagnosis.create",
      entityType: "diagnoses",
      entityId: diagnosisId,
      after: { medical_record_id: medicalRecordId, ...parsed.data },
    });

    revalidatePath(PATH, "layout");
    return { ok: true, message: "Diagnosis ditambahkan." };
  } catch (error) {
    console.error("[diagnosis.create]", error);
    return fail(PATH, { ok: false, message: "Gagal menambahkan diagnosis. Coba lagi." });
  }
}

/**
 * Tambah tindakan ke rekam medis.
 * Dokter, admin & paramedis — sejalan dengan policy RLS `treatments_insert`.
 * Tindakan yang menyebut alergen aktif wajib dikonfirmasi eksplisit.
 */
export async function createTreatmentAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff(["vet", "paramedic", "admin"], PATH);
  if ("error" in g) return g.error;

  const medicalRecordId = text(formData, "medical_record_id");
  if (!idSchema.safeParse(medicalRecordId).success) {
    return fail(PATH, { ok: false, message: "Rekam medis tidak valid." });
  }

  const record = await getMedicalRecord(medicalRecordId);
  if (!record) return fail(PATH, { ok: false, message: "Rekam medis tidak ditemukan." });

  const parsed = treatmentSchema.safeParse({
    name: text(formData, "name"),
    notes: text(formData, "notes"),
    performed_at: text(formData, "performed_at") || new Date().toISOString(),
  });

  if (!parsed.success) {
    return fail(PATH, {
      ok: false,
      message: "Periksa kembali tindakan.",
      errors: fieldErrors(parsed.error),
    });
  }

  const allergies = await getActiveAllergies(record.pet_id);
  const conflicts = findAllergyConflicts(
    allergies,
    `${parsed.data.name} ${parsed.data.notes ?? ""}`,
  );
  const allergyConfirmed = text(formData, "confirm_allergy") === "true";

  if (conflicts.length > 0 && !allergyConfirmed) {
    return fail(PATH, {
      ok: false,
      message: `Tindakan menyebut alergen aktif: ${conflicts.join(", ")}. Centang konfirmasi alergi setelah diperiksa.`,
    });
  }

  try {
    const treatmentId = await insertTreatment({
      medical_record_id: medicalRecordId,
      name: parsed.data.name,
      notes: parsed.data.notes,
      performed_by: g.staff.id,
      performed_at: parsed.data.performed_at,
    });

    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "treatment.create",
      entityType: "treatments",
      entityId: treatmentId,
      after: {
        medical_record_id: medicalRecordId,
        ...parsed.data,
        performed_by: g.staff.id,
        allergy_conflicts: conflicts,
        allergy_confirmed: allergyConfirmed,
      },
    });

    revalidatePath(PATH, "layout");
    return { ok: true, message: "Tindakan ditambahkan." };
  } catch (error) {
    console.error("[treatment.create]", error);
    return fail(PATH, { ok: false, message: "Gagal menambahkan tindakan. Coba lagi." });
  }
}

/**
 * Buat resep baru (status draft).
 * Dokter & admin.
 */
export async function createPrescriptionAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff(["vet", "admin"], PATH);
  if ("error" in g) return g.error;

  const visitId = text(formData, "visit_id");
  if (!idSchema.safeParse(visitId).success) {
    return fail(PATH, { ok: false, message: "Kunjungan tidak valid." });
  }

  const visit = await getVisitForPrescription(visitId);
  if (!visit) return fail(PATH, { ok: false, message: "Kunjungan tidak ditemukan." });

  try {
    assertVisitForPrescription(visit.status);
  } catch (error) {
    if (error instanceof PrescriptionError) return fail(PATH, { ok: false, message: error.message });
    throw error;
  }

  const pet = await getPetForPrescription(visit.pet_id);
  if (!pet) return fail(PATH, { ok: false, message: "Hewan tidak ditemukan." });

  try {
    const prescriptionId = await insertPrescription({
      visit_id: visitId,
      pet_id: visit.pet_id,
      vet_id: g.staff.id,
      status: "draft",
      notes: text(formData, "notes") || null,
    });

    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "prescription.create",
      entityType: "prescriptions",
      entityId: prescriptionId,
      after: { visit_id: visitId, pet_id: visit.pet_id, status: "draft" },
    });

    revalidatePath(PATH, "layout");
    return { ok: true, message: "Resep dibuat (draft)." };
  } catch (error) {
    console.error("[prescription.create]", error);
    return fail(PATH, { ok: false, message: "Gagal membuat resep. Coba lagi." });
  }
}

/**
 * Tambah item ke resep draft.
 * Dokter & admin. Sistem tidak menghitung saran dosis; dokter/admin wajib approve.
 */
export async function addPrescriptionItemAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff(["vet", "admin"], PATH);
  if ("error" in g) return g.error;

  const prescriptionId = text(formData, "prescription_id");
  if (!idSchema.safeParse(prescriptionId).success) {
    return fail(PATH, { ok: false, message: "Resep tidak valid." });
  }

  const prescription = await getPrescription(prescriptionId);
  if (!prescription) return fail(PATH, { ok: false, message: "Resep tidak ditemukan." });
  if (prescription.status !== "draft") {
    return fail(PATH, { ok: false, message: "Hanya resep draft yang bisa ditambah item." });
  }

  const drugId = text(formData, "drug_id");
  if (!idSchema.safeParse(drugId).success) {
    return fail(PATH, { ok: false, message: "Obat tidak valid." });
  }

  const drug = (await listActiveDrugs()).find((d) => d.id === drugId);
  if (!drug) return fail(PATH, { ok: false, message: "Obat tidak ditemukan atau tidak aktif." });

  const parsed = prescriptionItemDraftSchema.safeParse({
    drug_id: drugId,
    frequency: text(formData, "frequency"),
    duration_days: Number(text(formData, "duration_days")),
    quantity: Number(text(formData, "quantity")),
    instructions: text(formData, "instructions") || null,
    // approved_dose_mg & approved_dose_ml dikosongkan dulu; dokter approve nanti
    approved_dose_mg: undefined,
    approved_dose_ml: undefined,
  });

  if (!parsed.success) {
    return fail(PATH, {
      ok: false,
      message: "Periksa kembali item resep.",
      errors: fieldErrors(parsed.error),
    });
  }

  // Peringatan alergi juga ditegakkan di server, bukan hanya UI.
  const allergies = await getActiveAllergies(prescription.pet_id);
  const allergyConflicts = findDrugAllergyConflicts(allergies, drug);
  const allergyConfirmed = text(formData, "confirm_allergy") === "true";

  if (allergyConflicts.length > 0 && !allergyConfirmed) {
    return fail(PATH, {
      ok: false,
      message: `Obat cocok dengan alergi aktif: ${allergyConflicts.join(", ")}. Centang konfirmasi alergi setelah diperiksa.`,
    });
  }

  // Tidak ada kolom dosis mg/kg pada master obat, jadi sistem TIDAK menghitung saran.
  // Dokter mengisi approved_dose_mg secara eksplisit (dosis adalah keputusan dokter).
  try {
    const itemId = await insertPrescriptionItem({
      prescription_id: prescriptionId,
      drug_id: drugId,
      drug_name_snapshot: drug.name,
      frequency: parsed.data.frequency,
      duration_days: parsed.data.duration_days,
      quantity: parsed.data.quantity,
      instructions: parsed.data.instructions,
    });

    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "prescription_item.create",
      entityType: "prescription_items",
      entityId: itemId,
      after: {
        prescription_id: prescriptionId,
        drug_id: drugId,
        drug_name_snapshot: drug.name,
        frequency: parsed.data.frequency,
        duration_days: parsed.data.duration_days,
        quantity: parsed.data.quantity,
        approved_dose_mg: null,
        allergy_conflicts: allergyConflicts,
        allergy_confirmed: allergyConfirmed,
      },
    });

    revalidatePath(PATH, "layout");
    return { ok: true, message: "Item resep ditambahkan. Silakan setujui dosis." };
  } catch (error) {
    console.error("[prescription_item.create]", error);
    return fail(PATH, { ok: false, message: "Gagal menambahkan item resep. Coba lagi." });
  }
}

/**
 * Setujui dosis item resep (dokter/admin mengisi approved_dose_mg).
 * Dosis yang sudah disetujui bersifat tetap (koreksi = item/resep baru).
 * Memicu trigger DB check_dose_approver & prescription_items_append_only.
 */
export async function approvePrescriptionItemAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff(["vet", "admin"], PATH);
  if ("error" in g) return g.error;

  const itemId = text(formData, "item_id");
  if (!idSchema.safeParse(itemId).success) {
    return fail(PATH, { ok: false, message: "Item resep tidak valid." });
  }

  const item = await getPrescriptionItem(itemId);
  if (!item) return fail(PATH, { ok: false, message: "Item resep tidak ditemukan." });
  if (item.approved_dose_mg !== null) {
    return fail(PATH, {
      ok: false,
      message: "Dosis item ini sudah disetujui dan tidak bisa diubah. Buat item/resep baru untuk koreksi.",
    });
  }

  const prescription = await getPrescription(item.prescription_id);
  if (!prescription) return fail(PATH, { ok: false, message: "Resep tidak ditemukan." });
  if (prescription.status !== "draft") {
    return fail(PATH, { ok: false, message: "Dosis hanya bisa disetujui saat resep masih draft." });
  }

  const approvedDoseMg = Number(text(formData, "approved_dose_mg"));
  const approvedDoseMl = text(formData, "approved_dose_ml") ? Number(text(formData, "approved_dose_ml")) : null;

  if (!Number.isFinite(approvedDoseMg) || approvedDoseMg <= 0) {
    return fail(PATH, { ok: false, message: "Dosis yang disetujui harus lebih dari 0." });
  }
  if (approvedDoseMl !== null && (!Number.isFinite(approvedDoseMl) || approvedDoseMl <= 0)) {
    return fail(PATH, { ok: false, message: "Volume yang disetujui harus lebih dari 0." });
  }

  try {
    await updatePrescriptionItem(itemId, {
      approved_dose_mg: approvedDoseMg,
      approved_dose_ml: approvedDoseMl,
      approved_by: g.staff.id,
    });

    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "prescription_item.approve",
      entityType: "prescription_items",
      entityId: itemId,
      before: {
        approved_dose_mg: item.approved_dose_mg,
        approved_dose_ml: item.approved_dose_ml,
        approved_by: item.approved_by,
        calculated_dose_mg: item.calculated_dose_mg,
      },
      after: { approved_dose_mg: approvedDoseMg, approved_dose_ml: approvedDoseMl, approved_by: g.staff.id },
    });

    revalidatePath(PATH, "layout");
    return { ok: true, message: "Dosis disetujui." };
  } catch (error) {
    console.error("[prescription_item.approve]", error);
    // Tangkap error trigger DB (check_violation / restrict_violation)
    if (
      error instanceof Error &&
      (error.message.includes("check_violation") || error.message.includes("restrict_violation"))
    ) {
      return fail(PATH, { ok: false, message: error.message });
    }
    return fail(PATH, { ok: false, message: "Gagal menyetujui dosis. Coba lagi." });
  }
}

/**
 * Finalkan resep (draft → final).
 * Dokter & admin. Memicu trigger DB require_approved_doses.
 */
export async function finalizePrescriptionAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff(["vet", "admin"], PATH);
  if ("error" in g) return g.error;

  const prescriptionId = text(formData, "prescription_id");
  if (!idSchema.safeParse(prescriptionId).success) {
    return fail(PATH, { ok: false, message: "Resep tidak valid." });
  }

  const prescription = await getPrescription(prescriptionId);
  if (!prescription) return fail(PATH, { ok: false, message: "Resep tidak ditemukan." });
  try {
    assertPrescriptionTransition(prescription.status, "final");
  } catch (error) {
    if (error instanceof PrescriptionError) return fail(PATH, { ok: false, message: error.message });
    throw error;
  }

  // Validasi domain: item tidak kosong & semua approved
  const items = await listPrescriptionItems(prescriptionId);
  // Map DB rows to domain draft input type (approved_dose_mg is optional in draft)
  const domainItems: PrescriptionItemDraftInput[] = items.map((item) => ({
    drug_id: item.drug_id,
    calculated_dose_mg: item.calculated_dose_mg,
    approved_dose_mg: item.approved_dose_mg,
    approved_dose_ml: item.approved_dose_ml,
    frequency: item.frequency,
    duration_days: item.duration_days,
    quantity: item.quantity,
    instructions: item.instructions,
  }));
  try {
    assertPrescriptionNotEmpty(domainItems);
    assertAllItemsApproved(domainItems);
  } catch (error) {
    if (error instanceof PrescriptionError) return fail(PATH, { ok: false, message: error.message });
    throw error;
  }

  try {
    await updatePrescriptionStatus(prescriptionId, "final");

    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "prescription.finalize",
      entityType: "prescriptions",
      entityId: prescriptionId,
      before: { status: "draft" },
      after: { status: "final" },
    });

    revalidatePath(PATH, "layout");
    return { ok: true, message: "Resep difinalkan. Siap dispense." };
  } catch (error) {
    console.error("[prescription.finalize]", error);
    if (error instanceof Error && error.message.includes("check_violation")) {
      return fail(PATH, { ok: false, message: error.message });
    }
    return fail(PATH, { ok: false, message: "Gagal memfinalkan resep. Coba lagi." });
  }
}

/**
 * Serahkan resep final (final → dispensed) oleh dokter/paramedis.
 * Stok dipotong FIFO di DB lewat ledger `stock_movements` dalam satu transaksi.
 */
export async function dispensePrescriptionAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff(["vet", "paramedic"], PATH);
  if ("error" in g) return g.error;

  const prescriptionId = text(formData, "prescription_id");
  if (!idSchema.safeParse(prescriptionId).success) {
    return fail(PATH, { ok: false, message: "Resep tidak valid." });
  }

  const prescription = await getPrescription(prescriptionId);
  if (!prescription) return fail(PATH, { ok: false, message: "Resep tidak ditemukan." });

  try {
    assertCanDispense(g.staff.role);
    assertPrescriptionDispensable(prescription.status);
    assertPrescriptionTransition(prescription.status, "dispensed");
  } catch (error) {
    if (error instanceof PrescriptionError) return fail(PATH, { ok: false, message: error.message });
    throw error;
  }

  try {
    const result = await dispensePrescription(prescriptionId);

    await writeAudit({
      actorId: g.staff.id,
      actorRole: g.staff.role,
      action: "prescription.dispense",
      entityType: "prescriptions",
      entityId: prescriptionId,
      before: { status: prescription.status },
      after: {
        status: "dispensed",
        dispensed_by: g.staff.id,
        total_quantity: result.total_quantity,
        allocations: result.allocations,
      },
    });

    revalidatePath(PATH, "layout");
    return {
      ok: true,
      message: `Obat diserahkan. Stok dipotong dari ${result.allocations.length} batch.`,
    };
  } catch (error) {
    console.error("[prescription.dispense]", error);
    const message = error instanceof Error ? error.message : "";
    // Teruskan pesan stok/status dari fungsi DB agar petugas tahu penyebabnya.
    if (/stok|stock|final|dispensed|peran|privilege/i.test(message)) {
      return fail(PATH, { ok: false, message });
    }
    return fail(PATH, { ok: false, message: "Gagal menyerahkan obat. Coba lagi." });
  }
}

const ATTACHMENT_BUCKET = "medical-attachments";

/** Unggah satu file ke bucket privat. Melempar error agar pemanggil bisa menangani. */
async function putAttachmentFile(storagePath: string, file: File): Promise<void> {
  const supabase = await getSupabaseServerClient();
  const { error } = await supabase.storage
    .from(ATTACHMENT_BUCKET)
    .upload(storagePath, file, { contentType: file.type, upsert: false });
  if (error) throw error;
}

/**
 * Unggah lampiran rekam medis (D3). Admin/dokter/paramedis, maks 10 MB.
 * File disimpan di bucket privat; baris DB hanya dibuat setelah upload berhasil.
 */
export async function uploadAttachmentAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff(["admin", "vet", "paramedic"], PATH);
  if ("error" in g) return g.error;

  const recordId = text(formData, "medical_record_id");
  if (!idSchema.safeParse(recordId).success) {
    return fail(PATH, { ok: false, message: "Rekam medis tidak valid." });
  }

  const record = await getMedicalRecord(recordId);
  if (!record) return fail(PATH, { ok: false, message: "Rekam medis tidak ditemukan." });
  if (record.archived_at) return fail(PATH, { ok: false, message: "Rekam medis diarsipkan." });
  if (record.superseded_at) {
    return fail(PATH, { ok: false, message: "Versi ini sudah digantikan; buka versi terbaru." });
  }

  const visit = await getVisitForMedicalRecord(record.visit_id);
  if (!visit) return fail(PATH, { ok: false, message: "Kunjungan tidak ditemukan." });
  if (!canAttachDuringVisit(visit.status)) {
    return fail(PATH, {
      ok: false,
      message:
        "Kunjungan sudah selesai. Lampiran baru hanya bisa ditambahkan lewat form Ubah rekam medis.",
    });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) return fail(PATH, { ok: false, message: "Pilih file lampiran." });

  try {
    assertAttachmentFile({ name: file.name, type: file.type, size: file.size });
  } catch (error) {
    if (error instanceof AttachmentError) return fail(PATH, { ok: false, message: error.message });
    throw error;
  }

  const storagePath = attachmentStoragePath(recordId, file.type);
  try {
    await putAttachmentFile(storagePath, file);
  } catch (error) {
    console.error("[medical_record.attachment_upload]", error);
    return fail(PATH, { ok: false, message: "Gagal mengunggah file. Coba lagi." });
  }

  let attachmentId: string;
  try {
    attachmentId = await insertAttachment({
      medical_record_id: recordId,
      file_name: attachmentFileName(file.name),
      mime_type: file.type,
      size_bytes: file.size,
      storage_path: storagePath,
      uploaded_by: g.staff.id,
    });
  } catch (error) {
    console.error("[medical_record.attachment_add] file tanpa baris", storagePath, error);
    return fail(PATH, { ok: false, message: "Gagal menyimpan lampiran. Coba lagi." });
  }

  await writeAudit({
    actorId: g.staff.id,
    actorRole: g.staff.role,
    action: "medical_record.attachment_add",
    entityType: "medical_record_attachments",
    entityId: attachmentId,
    after: {
      medical_record_id: recordId,
      file_name: attachmentFileName(file.name),
      mime_type: file.type,
      size_bytes: file.size,
    },
  });

  revalidatePath(PATH, "layout");
  revalidatePath(ARCHIVE_PATH, "layout");
  return { ok: true, message: "Lampiran diunggah." };
}

/** Unduh lampiran lewat signed URL berumur pendek. Tidak pernah getPublicUrl. */
export async function downloadAttachmentAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff(["admin", "vet", "paramedic"], PATH);
  if ("error" in g) return g.error;

  const id = text(formData, "attachment_id");
  if (!idSchema.safeParse(id).success) {
    return fail(PATH, { ok: false, message: "Lampiran tidak valid." });
  }

  const attachment = await getAttachment(id);
  if (!attachment) return fail(PATH, { ok: false, message: "Lampiran tidak ditemukan." });
  if (!canDownloadAttachment(g.staff.role, attachment.archived_at !== null)) {
    return fail(PATH, { ok: false, message: "Lampiran yang diarsipkan hanya bisa dibuka admin." });
  }

  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase.storage
    .from(ATTACHMENT_BUCKET)
    .createSignedUrl(attachment.storage_path, 60);

  if (error || !data?.signedUrl) {
    console.error("[medical_record.attachment_download]", error);
    return fail(PATH, { ok: false, message: "Gagal membuka lampiran. Coba lagi." });
  }

  redirect(data.signedUrl);
}

/** Arsipkan lampiran (soft delete, file tetap di storage). Admin saja. */
export async function archiveAttachmentAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const g = await guardStaff(["admin"], ARCHIVE_PATH);
  if ("error" in g) return g.error;

  const id = text(formData, "attachment_id");
  if (!idSchema.safeParse(id).success) {
    return fail(ARCHIVE_PATH, { ok: false, message: "Lampiran tidak valid." });
  }

  const reason = text(formData, "reason").trim();
  if (reason.length < 3 || reason.length > 300) {
    return fail(ARCHIVE_PATH, {
      ok: false,
      message: "Alasan arsip wajib diisi (3–300 karakter).",
    });
  }

  const attachment = await getAttachment(id);
  if (!attachment) return fail(ARCHIVE_PATH, { ok: false, message: "Lampiran tidak ditemukan." });
  if (attachment.archived_at) {
    return fail(ARCHIVE_PATH, { ok: false, message: "Lampiran sudah diarsipkan." });
  }

  try {
    await archiveAttachment(id, g.staff.id, reason);
  } catch (error) {
    console.error("[medical_record.attachment_archive]", error);
    return fail(ARCHIVE_PATH, { ok: false, message: "Gagal mengarsipkan lampiran. Coba lagi." });
  }

  await writeAudit({
    actorId: g.staff.id,
    actorRole: g.staff.role,
    action: "medical_record.attachment_archive",
    entityType: "medical_record_attachments",
    entityId: id,
    before: { archived_at: null },
    after: { archived_at: new Date().toISOString(), reason, storage_path: attachment.storage_path },
  });

  revalidatePath(PATH, "layout");
  revalidatePath(ARCHIVE_PATH, "layout");
  return { ok: true, message: "Lampiran diarsipkan." };
}
