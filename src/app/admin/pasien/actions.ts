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
  restoreOwner,
  updateOwner,
  updateOwnerPhoto,
  updatePet,
  updatePetPhoto,
} from "@/lib/db/patients";
import {
  allergySchema,
  assertPetBelongsToOwner,
  conditionSchema,
  idSchema,
  ownerSchema,
  parsePetNames,
  PatientError,
  petNameSchema,
  petSchema,
} from "@/lib/domain/patient";
import {
  assertProfilePhoto,
  PROFILE_PHOTO_BUCKET,
  profilePhotoPath,
  ProfilePhotoError,
} from "@/lib/domain/profile-photo";
import type { StaffRole } from "@/lib/nav";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export type PatientFormState = FormState;

const OWNER_WRITERS: StaffRole[] = ["admin", "receptionist"];
const ALL_STAFF: StaffRole[] = ["admin", "receptionist", "vet", "paramedic"];
const CLINICAL_WRITERS: StaffRole[] = ["admin", "vet", "paramedic"];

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
  const listPath = "/admin/pasien/klien";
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
      message: "Periksa kembali data klien.",
      errors: fieldErrors(parsed.error),
    });
  }

  const petNames = parsePetNames(text(formData, "pet_names"));
  const badPet = petNames.find((name) => !petNameSchema.safeParse(name).success);
  if (petNames.length > 10 || badPet) {
    return fail(listPath, {
      ok: false,
      message: petNames.length > 10 ? "Maksimal 10 hewan sekaligus." : "Periksa nama hewan.",
      errors: { pet_names: ["Setiap nama hewan 2–120 karakter, pisahkan dengan koma."] },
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
        errors: { phone: ["Nomor ini sudah dipakai klien lain."] },
      });
    }
    console.error("[owner.create]", error);
    return fail(listPath, { ok: false, message: "Gagal menyimpan klien. Coba lagi." });
  }

  await writeAudit({
    actorId: g.staff.id,
    actorRole: g.staff.role,
    action: "client.create",
    entityType: "clients",
    entityId: ownerId,
    after: { ...parsed.data, pets: petNames },
  });

  try {
    for (const name of petNames) {
      const petInput = {
        name,
        species: "kucing" as const,
        breed: null,
        sex: "tidak_diketahui" as const,
        birth_date: null,
        weight_kg: null,
        color: null,
        microchip: null,
        notes: null,
      };
      const petId = await insertPet(ownerId, petInput, g.staff.id);
      await writeAudit({
        actorId: g.staff.id,
        actorRole: g.staff.role,
        action: "pet.create",
        entityType: "pets",
        entityId: petId,
        after: { client_id: ownerId, ...petInput },
      });
    }
  } catch (error) {
    console.error("[owner.create.pets]", error);
    try {
      await archiveOwner(ownerId);
    } catch (rollbackError) {
      console.error("[owner.create.rollback]", rollbackError);
    }
    return fail(listPath, {
      ok: false,
      message: "Klien gagal disimpan. Coba lagi.",
    });
  }

  revalidatePath(listPath);
  const backTo = text(formData, "redirectTo");
  redirect(backTo === listPath ? listPath : `/admin/pasien/klien/${ownerId}`);
}

export async function updateOwnerAction(
  ownerId: string,
  _prev: PatientFormState,
  formData: FormData,
): Promise<PatientFormState> {
  const ownerPath = `/admin/pasien/klien/${ownerId}`;
  const listPath = "/admin/pasien/klien";
  const backTo = text(formData, "redirectTo");
  const path = backTo === listPath ? listPath : ownerPath;

  const g = await guardStaff(OWNER_WRITERS, path);
  if ("error" in g) return g.error;

  if (!idSchema.safeParse(ownerId).success) {
    return fail(path, { ok: false, message: "Klien tidak valid." });
  }

  const owner = await getOwnerDetail(ownerId);
  if (!owner) return fail(path, { ok: false, message: "Klien tidak ditemukan." });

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
      message: "Periksa kembali data klien.",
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
        errors: { phone: ["Nomor ini sudah dipakai klien lain."] },
      });
    }
    console.error("[owner.update]", error);
    return fail(path, { ok: false, message: "Gagal memperbarui klien. Coba lagi." });
  }

  await writeAudit({
    actorId: g.staff.id,
    actorRole: g.staff.role,
    action: "client.update",
    entityType: "clients",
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
  const path = `/admin/pasien/klien/${ownerId}`;
  const g = await guardStaff(["admin"], path);
  if ("error" in g) return g.error;

  if (!idSchema.safeParse(ownerId).success) {
    return fail(path, { ok: false, message: "Klien tidak valid." });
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
    action: "client.link_portal",
    entityType: "client_users",
    entityId: ownerId,
    after: { client_id: ownerId, email: parsed.data.email },
  });

  revalidatePath(path);
  redirect(path);
}

export async function createPetAction(
  ownerId: string,
  _prev: PatientFormState,
  formData: FormData,
): Promise<PatientFormState> {
  const path = `/admin/pasien/klien/${ownerId}`;
  const g = await guardStaff(ALL_STAFF, path);
  if ("error" in g) return g.error;

  if (!idSchema.safeParse(ownerId).success) {
    return fail(path, { ok: false, message: "Klien tidak valid." });
  }

  const owner = await getOwnerDetail(ownerId);
  if (!owner) return fail(path, { ok: false, message: "Klien tidak ditemukan." });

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
    petId = await insertPet(ownerId, parsed.data, g.staff.id);
  } catch (error) {
    if (isDuplicate(error)) {
      return fail(path, {
        ok: false,
        message: "Nama hewan sudah dipakai.",
        errors: { name: ["Nama ini sudah ada untuk klien ini."] },
      });
    }
    console.error("[pet.create]", error);
    return fail(path, { ok: false, message: "Gagal menyimpan hewan. Coba lagi." });
  }

  await writeAudit({
    actorId: g.staff.id,
    actorRole: g.staff.role,
    action: "pet.create",
    entityType: "pets",
    entityId: petId,
    after: { client_id: ownerId, ...parsed.data },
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
  const ownerPath = `/admin/pasien/klien/${ownerId}`;
  const petPath = `/admin/pasien/hewan/${petId}`;
  const backTo = text(formData, "redirectTo");
  const path = [petPath, ownerPath, "/admin/pasien/hewan", "/admin/pasien/klien"].includes(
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
    assertPetBelongsToOwner(pet.client_id, ownerId);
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
    await updatePet(petId, parsed.data, g.staff.id);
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
  const path = `/admin/pasien/klien/${ownerId}`;
  const g = await guardStaff(CLINICAL_WRITERS, path);
  if ("error" in g) return g.error;

  const pet = await getPetById(petId);
  if (!pet) return fail(path, { ok: false, message: "Hewan tidak ditemukan." });
  try {
    assertPetBelongsToOwner(pet.client_id, ownerId);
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
  const path = `/admin/pasien/klien/${ownerId}`;
  const g = await guardStaff(CLINICAL_WRITERS, path);
  if ("error" in g) return g.error;

  const pet = await getPetById(petId);
  if (!pet) return fail(path, { ok: false, message: "Hewan tidak ditemukan." });
  try {
    assertPetBelongsToOwner(pet.client_id, ownerId);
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

export async function uploadProfilePhotoAction(
  _prev: PatientFormState,
  formData: FormData,
): Promise<PatientFormState> {
  const kind = text(formData, "kind");
  const entityId = text(formData, "entity_id");
  if (kind !== "client" && kind !== "pet") {
    return fail("/admin/pasien", { ok: false, message: "Jenis foto tidak valid." });
  }

  const path =
    kind === "client"
      ? `/admin/pasien/klien/${entityId}`
      : `/admin/pasien/hewan/${entityId}`;
  const g = await guardStaff(ALL_STAFF, path);
  if ("error" in g) return g.error;

  if (!idSchema.safeParse(entityId).success) {
    return fail(path, { ok: false, message: "Data tidak valid." });
  }

  const entity = kind === "client" ? await getOwnerDetail(entityId) : await getPetById(entityId);
  if (!entity) return fail(path, { ok: false, message: "Data tidak ditemukan." });

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return fail(path, { ok: false, message: "Pilih foto terlebih dahulu." });
  }

  try {
    assertProfilePhoto({ name: file.name, type: file.type, size: file.size });
  } catch (error) {
    if (error instanceof ProfilePhotoError) return fail(path, { ok: false, message: error.message });
    throw error;
  }

  const storagePath = profilePhotoPath(kind, entityId);
  const supabase = await getSupabaseServerClient();
  const { error: uploadError } = await supabase.storage
    .from(PROFILE_PHOTO_BUCKET)
    .upload(storagePath, file, { contentType: file.type, upsert: true });

  if (uploadError) {
    console.error("[profile-photo.upload]", uploadError);
    return fail(path, { ok: false, message: "Gagal mengunggah foto. Coba lagi." });
  }

  try {
    if (kind === "client") await updateOwnerPhoto(entityId, storagePath);
    else await updatePetPhoto(entityId, storagePath);
  } catch (error) {
    console.error("[profile-photo.save]", error);
    return fail(path, { ok: false, message: "Gagal menyimpan foto. Coba lagi." });
  }

  await writeAudit({
    actorId: g.staff.id,
    actorRole: g.staff.role,
    action: kind === "client" ? "client.photo_update" : "pet.photo_update",
    entityType: kind === "client" ? "clients" : "pets",
    entityId,
    after: { photo_path: storagePath },
  });

  revalidatePath("/admin/pasien");
  revalidatePath(path);
  return { ok: true, message: "Foto diperbarui." };
}

export async function archiveOwnerAction(ownerId: string): Promise<void> {
  const path = "/admin/pasien/klien";
  const g = await guardStaff(OWNER_WRITERS, path);
  if ("error" in g) return;
  if (!idSchema.safeParse(ownerId).success) return;

  const owner = await getOwnerDetail(ownerId);
  if (!owner) return;

  await archiveOwner(ownerId);

  await writeAudit({
    actorId: g.staff.id,
    actorRole: g.staff.role,
    action: "client.archive",
    entityType: "clients",
    entityId: ownerId,
    before: owner,
  });

  revalidatePath(path);
  revalidatePath("/admin/pasien/hewan");
  redirect(path);
}

export async function restoreOwnerAction(ownerId: string): Promise<void> {
  const listPath = "/admin/pasien/klien";
  const archivePath = `${listPath}?arsip=1`;
  const g = await guardStaff(OWNER_WRITERS, listPath);
  if ("error" in g) return;
  if (!idSchema.safeParse(ownerId).success) redirect(`${archivePath}&gagal=umum`);

  let owner: Awaited<ReturnType<typeof restoreOwner>>;
  try {
    owner = await restoreOwner(ownerId);
  } catch (error) {
    if (error instanceof PatientError) {
      const reason = error.message.includes("Nomor telepon") ? "nomor" : "hewan";
      redirect(`${archivePath}&gagal=${reason}`);
    }
    console.error("[client.restore]", error);
    redirect(`${archivePath}&gagal=umum`);
  }

  await writeAudit({
    actorId: g.staff.id,
    actorRole: g.staff.role,
    action: "client.restore",
    entityType: "clients",
    entityId: ownerId,
    before: owner,
  });

  revalidatePath(listPath);
  redirect(listPath);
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
