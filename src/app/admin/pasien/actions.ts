"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { fail, fieldErrors, type FormState, guardStaff, isDuplicate, text } from "@/lib/action";
import { writeAudit } from "@/lib/auth/audit";
import {
  archiveOwner,
  archivePet,
  insertAllergy,
  insertCondition,
  insertOwner,
  insertPet,
  getOwnerDetail,
  getPetById,
  linkOwnerPortal,
  updateOwner,
  updatePet,
} from "@/lib/db/patients";
import {
  allergySchema,
  assertPetBelongsToOwner,
  conditionSchema,
  idSchema,
  ownerSchema,
  PatientError,
  petSchema,
} from "@/lib/domain/patient";
import type { StaffRole } from "@/lib/nav";

export type PatientFormState = FormState;

const OWNER_WRITERS: StaffRole[] = ["owner", "admin", "receptionist"];
const ALL_STAFF: StaffRole[] = ["owner", "admin", "receptionist", "vet", "paramedic"];
const CLINICAL_WRITERS: StaffRole[] = ["owner", "admin", "vet", "paramedic"];

const portalEmailSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email wajib diisi")
    .max(160, "Email maksimal 160 karakter")
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Format email tidak valid"),
});

export async function createOwnerAction(
  _prev: PatientFormState,
  formData: FormData,
): Promise<PatientFormState> {
  const listPath = "/admin/pasien/pemilik";
  const g = await guardStaff(OWNER_WRITERS, listPath);
  if ("error" in g) return g.error;

  const parsed = ownerSchema.safeParse({
    full_name: text(formData, "full_name"),
    phone: text(formData, "phone"),
    email: text(formData, "email"),
    address: text(formData, "address"),
    notes: text(formData, "notes"),
  });

  if (!parsed.success) {
    return fail(listPath, {
      ok: false,
      message: "Periksa kembali data pemilik.",
      errors: fieldErrors(parsed.error),
    });
  }

  let ownerId: string;
  try {
    ownerId = await insertOwner(parsed.data);
  } catch (error) {
    if (isDuplicate(error)) {
      return fail(listPath, {
        ok: false,
        message: "Nomor telepon sudah terdaftar.",
        errors: { phone: ["Nomor ini sudah dipakai pemilik lain."] },
      });
    }
    console.error("[owner.create]", error);
    return fail(listPath, { ok: false, message: "Gagal menyimpan pemilik. Coba lagi." });
  }

  await writeAudit({
    actorId: g.staff.id,
    actorRole: g.staff.role,
    action: "owner.create",
    entityType: "owners",
    entityId: ownerId,
    after: parsed.data,
  });

  revalidatePath(listPath);
  const backTo = text(formData, "redirectTo");
  redirect(backTo === listPath ? listPath : `/admin/pasien/pemilik/${ownerId}`);
}

export async function updateOwnerAction(
  ownerId: string,
  _prev: PatientFormState,
  formData: FormData,
): Promise<PatientFormState> {
  const ownerPath = `/admin/pasien/pemilik/${ownerId}`;
  const listPath = "/admin/pasien/pemilik";
  const backTo = text(formData, "redirectTo");
  const path = backTo === listPath ? listPath : ownerPath;

  const g = await guardStaff(OWNER_WRITERS, path);
  if ("error" in g) return g.error;

  if (!idSchema.safeParse(ownerId).success) {
    return fail(path, { ok: false, message: "Pemilik tidak valid." });
  }

  const owner = await getOwnerDetail(ownerId);
  if (!owner) return fail(path, { ok: false, message: "Pemilik tidak ditemukan." });

  const parsed = ownerSchema.safeParse({
    full_name: text(formData, "full_name"),
    phone: text(formData, "phone"),
    email: text(formData, "email"),
    address: text(formData, "address"),
    notes: text(formData, "notes"),
  });

  if (!parsed.success) {
    return fail(path, {
      ok: false,
      message: "Periksa kembali data pemilik.",
      errors: fieldErrors(parsed.error),
    });
  }

  try {
    await updateOwner(ownerId, parsed.data);
  } catch (error) {
    if (isDuplicate(error)) {
      return fail(path, {
        ok: false,
        message: "Nomor telepon sudah terdaftar.",
        errors: { phone: ["Nomor ini sudah dipakai pemilik lain."] },
      });
    }
    console.error("[owner.update]", error);
    return fail(path, { ok: false, message: "Gagal memperbarui pemilik. Coba lagi." });
  }

  await writeAudit({
    actorId: g.staff.id,
    actorRole: g.staff.role,
    action: "owner.update",
    entityType: "owners",
    entityId: ownerId,
    before: owner,
    after: parsed.data,
  });

  revalidatePath(listPath);
  revalidatePath(ownerPath);
  redirect(path);
}

export async function linkOwnerPortalAction(
  ownerId: string,
  _prev: PatientFormState,
  formData: FormData,
): Promise<PatientFormState> {
  const path = `/admin/pasien/pemilik/${ownerId}`;
  const g = await guardStaff(["owner", "admin"], path);
  if ("error" in g) return g.error;

  if (!idSchema.safeParse(ownerId).success) {
    return fail(path, { ok: false, message: "Pemilik tidak valid." });
  }

  const parsed = portalEmailSchema.safeParse({ email: text(formData, "email") });
  if (!parsed.success) {
    return fail(path, {
      ok: false,
      message: "Periksa email akun portal.",
      errors: fieldErrors(parsed.error),
    });
  }

  try {
    await linkOwnerPortal(ownerId, parsed.data.email);
  } catch (error) {
    if (error instanceof PatientError) {
      return fail(path, { ok: false, message: error.message });
    }
    console.error("[owner.link_portal]", error);
    return fail(path, { ok: false, message: "Gagal menautkan akun portal. Coba lagi." });
  }

  await writeAudit({
    actorId: g.staff.id,
    actorRole: g.staff.role,
    action: "owner.link_portal",
    entityType: "owner_users",
    entityId: ownerId,
    after: { owner_id: ownerId, email: parsed.data.email },
  });

  revalidatePath(path);
  redirect(path);
}

export async function createPetAction(
  ownerId: string,
  _prev: PatientFormState,
  formData: FormData,
): Promise<PatientFormState> {
  const path = `/admin/pasien/pemilik/${ownerId}`;
  const g = await guardStaff(ALL_STAFF, path);
  if ("error" in g) return g.error;

  if (!idSchema.safeParse(ownerId).success) {
    return fail(path, { ok: false, message: "Pemilik tidak valid." });
  }

  const owner = await getOwnerDetail(ownerId);
  if (!owner) return fail(path, { ok: false, message: "Pemilik tidak ditemukan." });

  const parsed = petSchema.safeParse({
    name: text(formData, "name"),
    species: text(formData, "species"),
    breed: text(formData, "breed"),
    sex: text(formData, "sex"),
    birth_date: text(formData, "birth_date"),
    weight_kg: text(formData, "weight_kg"),
    color: text(formData, "color"),
    microchip: text(formData, "microchip"),
    notes: text(formData, "notes"),
  });

  if (!parsed.success) {
    return fail(path, {
      ok: false,
      message: "Periksa kembali data hewan.",
      errors: fieldErrors(parsed.error),
    });
  }

  let petId: string;
  try {
    petId = await insertPet(ownerId, parsed.data);
  } catch (error) {
    console.error("[pet.create]", error);
    return fail(path, { ok: false, message: "Gagal menyimpan hewan. Coba lagi." });
  }

  await writeAudit({
    actorId: g.staff.id,
    actorRole: g.staff.role,
    action: "pet.create",
    entityType: "pets",
    entityId: petId,
    after: { owner_id: ownerId, ...parsed.data },
  });

  const listPath = "/admin/pasien/hewan";
  const backTo = text(formData, "redirectTo");
  revalidatePath("/admin/pasien");
  revalidatePath(path);
  revalidatePath(listPath);
  redirect(backTo === listPath ? listPath : path);
}

export async function updatePetAction(
  petId: string,
  ownerId: string,
  _prev: PatientFormState,
  formData: FormData,
): Promise<PatientFormState> {
  const ownerPath = `/admin/pasien/pemilik/${ownerId}`;
  const petPath = `/admin/pasien/hewan/${petId}`;
  // Hanya tujuan yang dikenal; jangan biarkan form menentukan URL bebas.
  const backTo = text(formData, "redirectTo");
  const path = [petPath, ownerPath, "/admin/pasien/hewan", "/admin/pasien/pemilik"].includes(
    backTo,
  )
    ? backTo
    : ownerPath;
  const g = await guardStaff(ALL_STAFF, path);
  if ("error" in g) return g.error;

  if (!idSchema.safeParse(petId).success || !idSchema.safeParse(ownerId).success) {
    return fail(path, { ok: false, message: "Data hewan tidak valid." });
  }

  const pet = await getPetById(petId);
  if (!pet) return fail(path, { ok: false, message: "Hewan tidak ditemukan." });

  try {
    assertPetBelongsToOwner(pet.owner_id, ownerId);
  } catch (error) {
    if (error instanceof PatientError) return fail(path, { ok: false, message: error.message });
    throw error;
  }

  const parsed = petSchema.safeParse({
    name: text(formData, "name"),
    species: text(formData, "species"),
    breed: text(formData, "breed"),
    sex: text(formData, "sex"),
    birth_date: text(formData, "birth_date"),
    weight_kg: text(formData, "weight_kg"),
    color: text(formData, "color"),
    microchip: text(formData, "microchip"),
    notes: text(formData, "notes"),
  });

  if (!parsed.success) {
    return fail(path, {
      ok: false,
      message: "Periksa kembali data hewan.",
      errors: fieldErrors(parsed.error),
    });
  }

  try {
    await updatePet(petId, parsed.data);
  } catch (error) {
    console.error("[pet.update]", error);
    return fail(path, { ok: false, message: "Gagal memperbarui hewan. Coba lagi." });
  }

  await writeAudit({
    actorId: g.staff.id,
    actorRole: g.staff.role,
    action: "pet.update",
    entityType: "pets",
    entityId: petId,
    before: pet,
    after: parsed.data,
  });

  revalidatePath("/admin/pasien");
  revalidatePath(path);
  redirect(path);
}

export async function addAllergyAction(
  petId: string,
  ownerId: string,
  _prev: PatientFormState,
  formData: FormData,
): Promise<PatientFormState> {
  const path = `/admin/pasien/pemilik/${ownerId}`;
  const g = await guardStaff(CLINICAL_WRITERS, path);
  if ("error" in g) return g.error;

  const pet = await getPetById(petId);
  if (!pet) return fail(path, { ok: false, message: "Hewan tidak ditemukan." });
  try {
    assertPetBelongsToOwner(pet.owner_id, ownerId);
  } catch (error) {
    if (error instanceof PatientError) return fail(path, { ok: false, message: error.message });
    throw error;
  }

  const parsed = allergySchema.safeParse({
    allergen: text(formData, "allergen"),
    reaction: text(formData, "reaction"),
    severity: text(formData, "severity"),
  });

  if (!parsed.success) {
    return fail(path, {
      ok: false,
      message: "Periksa kembali data alergi.",
      errors: fieldErrors(parsed.error),
    });
  }

  try {
    await insertAllergy(petId, g.staff.id, parsed.data);
  } catch (error) {
    console.error("[pet_allergy.create]", error);
    return fail(path, { ok: false, message: "Gagal menyimpan alergi. Coba lagi." });
  }

  await writeAudit({
    actorId: g.staff.id,
    actorRole: g.staff.role,
    action: "pet_allergy.create",
    entityType: "pet_allergies",
    entityId: petId,
    after: parsed.data,
  });

  revalidatePath(path);
  redirect(path);
}

export async function addConditionAction(
  petId: string,
  ownerId: string,
  _prev: PatientFormState,
  formData: FormData,
): Promise<PatientFormState> {
  const path = `/admin/pasien/pemilik/${ownerId}`;
  const g = await guardStaff(CLINICAL_WRITERS, path);
  if ("error" in g) return g.error;

  const pet = await getPetById(petId);
  if (!pet) return fail(path, { ok: false, message: "Hewan tidak ditemukan." });
  try {
    assertPetBelongsToOwner(pet.owner_id, ownerId);
  } catch (error) {
    if (error instanceof PatientError) return fail(path, { ok: false, message: error.message });
    throw error;
  }

  const parsed = conditionSchema.safeParse({
    name: text(formData, "name"),
    diagnosed_on: text(formData, "diagnosed_on"),
    notes: text(formData, "notes"),
  });

  if (!parsed.success) {
    return fail(path, {
      ok: false,
      message: "Periksa kembali data kondisi.",
      errors: fieldErrors(parsed.error),
    });
  }

  try {
    await insertCondition(petId, g.staff.id, parsed.data);
  } catch (error) {
    console.error("[pet_condition.create]", error);
    return fail(path, { ok: false, message: "Gagal menyimpan kondisi. Coba lagi." });
  }

  await writeAudit({
    actorId: g.staff.id,
    actorRole: g.staff.role,
    action: "pet_condition.create",
    entityType: "pet_conditions",
    entityId: petId,
    after: parsed.data,
  });

  revalidatePath(path);
  redirect(path);
}

export async function archiveOwnerAction(ownerId: string): Promise<void> {
  const path = "/admin/pasien/pemilik";
  const g = await guardStaff(OWNER_WRITERS, path);
  if ("error" in g) return;
  if (!idSchema.safeParse(ownerId).success) return;

  const owner = await getOwnerDetail(ownerId);
  if (!owner) return;

  await archiveOwner(ownerId);

  await writeAudit({
    actorId: g.staff.id,
    actorRole: g.staff.role,
    action: "owner.archive",
    entityType: "owners",
    entityId: ownerId,
    before: owner,
  });

  revalidatePath(path);
  revalidatePath("/admin/pasien/hewan");
  redirect(path);
}

export async function archivePetAction(petId: string): Promise<void> {
  const path = "/admin/pasien/hewan";
  const g = await guardStaff(ALL_STAFF, path);
  if ("error" in g) return;
  if (!idSchema.safeParse(petId).success) return;

  const pet = await getPetById(petId);
  if (!pet) return;

  await archivePet(petId);

  await writeAudit({
    actorId: g.staff.id,
    actorRole: g.staff.role,
    action: "pet.archive",
    entityType: "pets",
    entityId: petId,
    before: pet,
  });

  revalidatePath(path);
  redirect(path);
}
