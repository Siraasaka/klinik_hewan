import { describe, expect, it } from "vitest";
import {
  assertTransferAllowed,
  assertTransferCompletion,
  assertVisitUntouched,
  isClinicalService,
  isTransferred,
  matchVaccineProgram,
  matchesModule,
  serviceModule,
  transferHref,
  transferReason,
  VisitTransferError,
  type VisitContent,
} from "./visit-transfer";

const empty: VisitContent = { vitals: 0, medicalRecords: 0, invoices: 0, prescriptions: 0 };

describe("klasifikasi layanan", () => {
  it("memetakan layanan non-klinis ke modulnya", () => {
    expect(serviceModule("grooming")).toMatchObject({ path: "/admin/grooming" });
    expect(serviceModule("vaksin")).toMatchObject({ path: "/admin/vaksinasi" });
    expect(serviceModule("rawat_inap")).toMatchObject({
      path: "/admin/rawat-inap",
      boardingKind: "inap",
    });
    expect(serviceModule("penitipan")).toMatchObject({ boardingKind: "penitipan" });
  });

  it("konsultasi/bedah/lab/tanpa kategori tetap klinis", () => {
    for (const category of ["konsultasi", "bedah", "laboratorium", "lainnya", null]) {
      expect(serviceModule(category)).toBeNull();
      expect(isClinicalService(category)).toBe(true);
    }
    expect(isClinicalService("grooming")).toBe(false);
  });
});

describe("guard masih mentah", () => {
  it("lolos bila belum ada isi klinis", () => {
    expect(() => assertVisitUntouched(empty)).not.toThrow();
  });

  it.each([
    ["vitals", "tanda vital"],
    ["medicalRecords", "rekam medis"],
    ["invoices", "invoice"],
    ["prescriptions", "resep"],
  ] as const)("menolak bila sudah ada %s", (key, label) => {
    expect(() => assertVisitUntouched({ ...empty, [key]: 1 })).toThrow(label);
  });

  it("hanya menerima status checked_in", () => {
    expect(() => assertTransferAllowed("checked_in", empty)).not.toThrow();
    for (const status of ["triaged", "in_exam", "treatment", "awaiting_payment"] as const) {
      expect(() => assertTransferAllowed(status, empty)).toThrow(VisitTransferError);
    }
  });

  it("menolak status mentah yang sudah punya SOAP", () => {
    expect(() =>
      assertTransferAllowed("checked_in", { ...empty, medicalRecords: 1 }),
    ).toThrow("rekam medis");
  });

  it("modul hanya menutup kunjungan mentah ke awaiting_payment", () => {
    expect(() => assertTransferCompletion("checked_in")).not.toThrow();
    expect(() => assertTransferCompletion("triaged")).toThrow(VisitTransferError);
    expect(() => assertTransferCompletion("awaiting_payment")).toThrow(VisitTransferError);
  });

  it("mencocokkan kategori layanan dengan modul tujuan", () => {
    expect(matchesModule("grooming", serviceModule("grooming")!)).toBe(true);
    expect(matchesModule("penitipan", serviceModule("penitipan")!)).toBe(true);
    expect(matchesModule("rawat_inap", serviceModule("penitipan")!)).toBe(false);
    expect(matchesModule("konsultasi", serviceModule("grooming")!)).toBe(false);
    expect(matchesModule(null, serviceModule("vaksin")!)).toBe(false);
  });
});

describe("prefill program vaksin", () => {
  const programs = [{ name: "Vaksin F4 (Feline)" }, { name: "Vaksin rabies" }];

  it("memetakan nama layanan ke program", () => {
    expect(matchVaccineProgram("Vaksin F4", programs)?.name).toBe("Vaksin F4 (Feline)");
    expect(matchVaccineProgram("Vaksin rabies", programs)?.name).toBe("Vaksin rabies");
  });

  it("tanpa nama layanan atau tanpa kecocokan → manual", () => {
    expect(matchVaccineProgram(null, programs)).toBeNull();
    expect(matchVaccineProgram("Vaksin DHPP", [{ name: "Vaksin F4 (Feline)" }])).toBeNull();
  });
});

describe("alasan & tautan pindah", () => {
  it("menulis alasan yang dikenali riwayat", () => {
    const target = serviceModule("penitipan")!;
    expect(transferReason(target)).toBe("Dipindahkan ke modul Penitipan");
    expect(isTransferred(transferReason(target))).toBe(true);
    expect(isTransferred("Dibatalkan dari antrean")).toBe(false);
    expect(isTransferred(null)).toBe(false);
  });

  it("membawa kunjungan, hewan, layanan, dan jenis hunian", () => {
    const href = transferHref(serviceModule("penitipan")!, {
      visitId: "v1",
      petId: "p1",
      serviceId: "s1",
    });
    expect(href).toContain("/admin/rawat-inap?");
    expect(href).toContain("visit_id=v1");
    expect(href).toContain("pet_id=p1");
    expect(href).toContain("service_id=s1");
    expect(href).toContain("kind=penitipan");
  });
});
