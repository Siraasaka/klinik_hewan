/**
 * Domain foto profil klien & hewan — tanpa I/O.
 * Bucket privat, hanya staf yang boleh membaca/mengunggah (lihat 0069).
 */

export class ProfilePhotoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProfilePhotoError";
  }
}

export const PROFILE_PHOTO_BUCKET = "profile-photos";
export const PROFILE_PHOTO_MAX_BYTES = 5 * 1024 * 1024;

const MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export function assertProfilePhoto(file: { name: string; type: string; size: number }): void {
  if (file.size <= 0) throw new ProfilePhotoError("File kosong.");
  if (file.size > PROFILE_PHOTO_MAX_BYTES) {
    throw new ProfilePhotoError("Ukuran foto maksimal 5 MB.");
  }
  if (!(MIME_TYPES as readonly string[]).includes(file.type)) {
    throw new ProfilePhotoError("Hanya foto JPEG, PNG, atau WebP yang diizinkan.");
  }
  if (file.name.trim().length === 0) throw new ProfilePhotoError("Nama file tidak valid.");
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Path tetap per entitas supaya foto baru menimpa yang lama (bucket tidak
 * menyimpan riwayat). Tanpa ekstensi; content-type berasal dari metadata upload.
 */
export function profilePhotoPath(kind: "client" | "pet", entityId: string): string {
  if (!UUID.test(entityId)) throw new ProfilePhotoError("Data tidak valid.");
  return `${kind === "client" ? "clients" : "pets"}/${entityId}`;
}
