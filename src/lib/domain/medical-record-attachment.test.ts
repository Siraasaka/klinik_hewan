import { describe, expect, it } from "vitest";
import {
  assertAttachmentFile,
  attachmentFileName,
  attachmentStoragePath,
  canAttachDuringVisit,
  canDownloadAttachment,
  canUploadAttachment,
  AttachmentError,
} from "./medical-record-attachment";

const RECORD_ID = "11111111-1111-4111-8111-111111111111";

describe("lampiran rekam medis", () => {
  it("menerima PNG, JPEG, WebP, dan PDF", () => {
    for (const type of ["image/png", "image/jpeg", "image/webp", "application/pdf"]) {
      expect(() => assertAttachmentFile({ name: "hasil", type, size: 1024 })).not.toThrow();
    }
  });

  it("menolak tipe lain, file kosong, dan file di atas 10 MB", () => {
    expect(() => assertAttachmentFile({ name: "a.svg", type: "image/svg+xml", size: 10 })).toThrow(
      "Hanya PNG",
    );
    expect(() => assertAttachmentFile({ name: "a.pdf", type: "application/pdf", size: 0 })).toThrow(
      "File kosong",
    );
    expect(() =>
      assertAttachmentFile({ name: "a.pdf", type: "application/pdf", size: 10 * 1024 * 1024 + 1 }),
    ).toThrow("maksimal 10 MB");
  });

  it("menyusun path dari record id dan ekstensi MIME", () => {
    expect(attachmentStoragePath(RECORD_ID, "application/pdf", "token")).toBe(
      `${RECORD_ID}/token.pdf`,
    );
    expect(attachmentStoragePath(RECORD_ID, "image/jpeg", "token")).toBe(
      `${RECORD_ID}/token.jpg`,
    );
    expect(() => attachmentStoragePath("bukan-uuid", "application/pdf", "token")).toThrow(
      AttachmentError,
    );
  });

  it("membersihkan nama file tanpa membuang namanya", () => {
    expect(attachmentFileName("  hasil lab.pdf  ")).toBe("hasil lab.pdf");
    expect(attachmentFileName("a/b\\c.pdf")).toBe("a-b-c.pdf");
    expect(attachmentFileName("   ")).toBe("lampiran");
  });

  it("membatasi unggah dan unduhan arsip per peran", () => {
    for (const role of ["admin", "vet", "paramedic"]) {
      expect(canUploadAttachment(role)).toBe(true);
    }
    expect(canUploadAttachment("receptionist")).toBe(false);
    expect(canUploadAttachment("client")).toBe(false);

    expect(canDownloadAttachment("vet", false)).toBe(true);
    expect(canDownloadAttachment("admin", true)).toBe(true);
    expect(canDownloadAttachment("vet", true)).toBe(false);
    expect(canDownloadAttachment("paramedic", true)).toBe(false);
  });

  it("hanya mengizinkan unggah ruang periksa selama kunjungan aktif", () => {
    for (const status of ["triaged", "in_exam", "treatment"]) {
      expect(canAttachDuringVisit(status)).toBe(true);
    }
    for (const status of ["awaiting_payment", "paid", "completed", "cancelled", "no_show"]) {
      expect(canAttachDuringVisit(status)).toBe(false);
    }
  });
});
