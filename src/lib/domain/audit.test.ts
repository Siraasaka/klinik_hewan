import { describe, expect, it } from "vitest";
import { auditActionLabel, auditActorLabel, auditEntityLabel, auditPurgeNotice, toCsv } from "./audit";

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

describe("retensi audit log", () => {
  it("diam bila masih jauh dari tanggal 1", () => {
    expect(auditPurgeNotice("2026-11-20")).toBeNull();
    expect(auditPurgeNotice("2026-12-01")).toBeNull();
  });

  it("mengingatkan 5 hari terakhir, termasuk akhir tahun dan Februari", () => {
    expect(auditPurgeNotice("2026-11-26")).toMatchObject({ daysLeft: 5, purgeLabel: "1 Desember" });
    expect(auditPurgeNotice("2026-12-31")).toMatchObject({ daysLeft: 1, purgeLabel: "1 Januari" });
    expect(auditPurgeNotice("2028-02-29")?.daysLeft).toBe(1);
    expect(auditPurgeNotice("2026-11-30")?.monthLabel).toBe("November 2026");
  });
});

describe("toCsv", () => {
  it("meng-escape koma, kutip, baris baru, dan JSON", () => {
    const csv = toCsv(["a", "b"], [["x,y", 'kata "kutip"'], [null, { k: 1 }], ["baris\nbaru", 3]]);
    expect(csv.startsWith("﻿a,b\r\n")).toBe(true);
    expect(csv).toContain('"x,y","kata ""kutip"""');
    expect(csv).toContain(',"{""k"":1}"');
    expect(csv).toContain('"baris\nbaru",3');
  });
});
