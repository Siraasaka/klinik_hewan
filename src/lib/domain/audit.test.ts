import { describe, expect, it } from "vitest";
import { auditActionLabel, auditActorLabel, auditEntityLabel } from "./audit";

describe("label audit", () => {
  it("menerjemahkan aksi dan entitas yang dikenal", () => {
    expect(auditActionLabel("payment.create")).toBe("Catat pembayaran");
    expect(auditEntityLabel("boarding_stays")).toBe("Rawat inap");
  });

  it("mempertahankan kode tak dikenal agar tidak menyembunyikan data", () => {
    expect(auditActionLabel("fitur.baru")).toBe("fitur.baru");
    expect(auditEntityLabel("tabel_baru")).toBe("tabel_baru");
  });

  it("menampilkan pelaku sistem dan klien", () => {
    expect(auditActorLabel(null, null)).toBe("Sistem");
    expect(auditActorLabel(null, "client")).toBe("Klien");
    expect(auditActorLabel("Rina Kusuma", "admin")).toBe("Rina Kusuma");
    expect(auditActorLabel(null, "vet")).toBe("Dokter hewan");
  });
});
