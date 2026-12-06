/**
 * Domain lampiran rekam medis — tanpa I/O.
 *
 * Aturan D3: PNG/JPEG/WebP/PDF, maksimal 10 MB per file, bucket privat.
 * Unggah: admin, dokter, paramedis. Arsip: admin saja. Tidak ada hard delete.
 */

export class AttachmentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AttachmentError";
  }
}

export const ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;

/** Total per simpan di form Ubah; batas body Server Action 12 MB. */
export const ATTACHMENT_MAX_BATCH_BYTES = 10 * 1024 * 1024;

export const ATTACHMENT_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
] as const;

const EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

/** Peran yang boleh mengunggah lampiran. */
export function canUploadAttachment(role: string): boolean {
  return ["admin", "vet", "paramedic"].includes(role);
}

/**
 * Unggah dari ruang Pemeriksaan hanya selama kunjungan masih diperiksa.
 * Setelah selesai, lampiran baru hanya lewat form Ubah (versi baru).
 */
export function canAttachDuringVisit(status: string): boolean {
  return ["triaged", "in_exam", "treatment"].includes(status);
}

/** Lampiran yang diarsipkan hanya boleh dibuka admin. */
export function canDownloadAttachment(role: string, archived: boolean): boolean {
  return !archived || role === "admin";
}

export function isAttachmentMimeType(type: string): boolean {
  return (ATTACHMENT_MIME_TYPES as readonly string[]).includes(type);
}

/**
 * Validasi file sebelum menyentuh storage. Tipe dan ukuran juga dijaga bucket,
 * tetapi penolakan di sini memberi pesan yang jelas ke pengguna.
 */
export function assertAttachmentFile(file: { name: string; type: string; size: number }): void {
  if (file.size <= 0) throw new AttachmentError("File kosong.");
  if (file.size > ATTACHMENT_MAX_BYTES) throw new AttachmentError("Ukuran file maksimal 10 MB.");
  if (!isAttachmentMimeType(file.type)) {
    throw new AttachmentError("Hanya PNG, JPEG, WebP, atau PDF yang diizinkan.");
  }
  if (file.name.trim().length === 0) throw new AttachmentError("Nama file tidak valid.");
}

/** Path storage: <medical_record_id>/<uuid>.<ext>. Extension dari MIME, bukan nama file. */
export function attachmentStoragePath(
  medicalRecordId: string,
  mimeType: string,
  token: string = crypto.randomUUID(),
): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(medicalRecordId)) {
    throw new AttachmentError("Rekam medis tidak valid.");
  }
  const extension = EXTENSIONS[mimeType];
  if (!extension) throw new AttachmentError("Tipe file tidak didukung.");
  return `${medicalRecordId}/${token}.${extension}`;
}

/** Nama asli disimpan apa adanya (dipotong) hanya untuk ditampilkan. */
export function attachmentFileName(name: string): string {
  const trimmed = name.trim().replace(/[\\/]+/g, "-");
  return (trimmed || "lampiran").slice(0, 255);
}
