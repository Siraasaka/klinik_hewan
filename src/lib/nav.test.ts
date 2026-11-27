import { describe, expect, it } from "vitest";
import { ADMIN_NAV, findNavItem, visibleNav, type StaffRole } from "./nav";

const hrefs = (role: StaffRole) =>
  visibleNav(role)
    .flatMap((group) => group.items.map((item) => item.href))
    .filter((href): href is string => Boolean(href));

describe("visibleNav", () => {
  it("menyembunyikan kasir & laporan dari paramedis", () => {
    const paramedic = hrefs("paramedic");
    expect(paramedic).not.toContain("/admin/kasir");
    expect(paramedic).not.toContain("/admin/laporan");
    expect(paramedic).toContain("/admin/antrean");
  });

  it("memberi resepsionis akses kasir tetapi bukan pengaturan", () => {
    const receptionist = hrefs("receptionist");
    expect(receptionist).toContain("/admin/kasir");
    expect(receptionist).not.toContain("/admin/pengaturan");
  });

  it("menyembunyikan rekam medis dari resepsionis saja", () => {
    expect(hrefs("receptionist")).not.toContain("/admin/medis");
    expect(hrefs("owner")).toContain("/admin/medis");
    expect(hrefs("admin")).toContain("/admin/medis");
    expect(hrefs("vet")).toContain("/admin/medis");
    expect(hrefs("paramedic")).toContain("/admin/medis");
  });

  it("memberi owner dan admin seluruh menu", () => {
    const all = ADMIN_NAV.flatMap((group) => group.items.map((item) => item.href)).filter(
      (href): href is string => Boolean(href),
    );
    expect(hrefs("owner").sort()).toEqual([...all].sort());
    expect(hrefs("admin").sort()).toEqual([...all].sort());
  });

  it("menampilkan audit log hanya untuk owner dan admin", () => {
    expect(hrefs("owner")).toContain("/admin/audit-log");
    expect(hrefs("admin")).toContain("/admin/audit-log");
    for (const role of ["receptionist", "vet", "paramedic"] as const) {
      expect(hrefs(role)).not.toContain("/admin/audit-log");
    }
  });

  it("menampilkan laporan hanya untuk owner dan admin", () => {
    expect(hrefs("owner")).toContain("/admin/laporan");
    expect(hrefs("admin")).toContain("/admin/laporan");
    expect(hrefs("receptionist")).not.toContain("/admin/laporan");
  });

  it("tidak menyisakan grup kosong", () => {
    for (const role of ["owner", "admin", "receptionist", "vet", "paramedic"] as const) {
      for (const group of visibleNav(role)) {
        expect(group.items.length).toBeGreaterThan(0);
      }
    }
  });
});

describe("findNavItem", () => {
  it("menemukan item berdasarkan href", () => {
    expect(findNavItem("/admin/kasir")?.label).toBe("Kasir");
    expect(findNavItem("/tidak-ada")).toBeUndefined();
  });

  it("memakai item terpanjang untuk halaman anak", () => {
    expect(findNavItem("/admin/pasien/pemilik")?.label).toBe("Pemilik");
    expect(findNavItem("/admin/pasien/pemilik/abc")?.label).toBe("Pemilik");
    expect(findNavItem("/admin/pasien/hewan/abc")?.label).toBe("Hewan");
  });
});

describe("submenu pasien", () => {
  it("Pasien hanya toggle, tanpa halaman sendiri", () => {
    const pasien = ADMIN_NAV.flatMap((group) => group.items).find(
      (item) => item.label === "Pasien",
    );
    expect(pasien?.href).toBeUndefined();
    expect(pasien?.children?.map((child) => child.href)).toEqual([
      "/admin/pasien/pemilik",
      "/admin/pasien/hewan",
    ]);
  });
});
