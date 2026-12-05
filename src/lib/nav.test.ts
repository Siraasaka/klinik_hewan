import { describe, expect, it } from "vitest";
import { ADMIN_NAV, findNavItem, visibleNav, type StaffRole } from "./nav";

const hrefs = (role: StaffRole) =>
  visibleNav(role)
    .flatMap((group) => group.items.map((item) => item.href))
    .filter((href): href is string => Boolean(href));

describe("visibleNav", () => {
  it("memberi semua staf akses kasir, tetapi laporan tetap admin", () => {
    for (const role of ["paramedic", "vet", "receptionist"] as const) {
      expect(hrefs(role)).toContain("/admin/kasir");
      expect(hrefs(role)).not.toContain("/admin/laporan");
    }
    expect(hrefs("paramedic")).toContain("/admin/antrean");
  });

  it("memberi resepsionis akses kasir tetapi bukan pengaturan", () => {
    const receptionist = hrefs("receptionist");
    expect(receptionist).toContain("/admin/kasir");
    expect(receptionist).not.toContain("/admin/pengaturan");
  });

  it("menyembunyikan rekam medis dari resepsionis saja", () => {
    expect(hrefs("receptionist")).not.toContain("/admin/medis");
    expect(hrefs("admin")).toContain("/admin/medis");
    expect(hrefs("vet")).toContain("/admin/medis");
    expect(hrefs("paramedic")).toContain("/admin/medis");
    expect(hrefs("receptionist")).not.toContain("/admin/pemeriksaan");
    expect(hrefs("admin")).toContain("/admin/pemeriksaan");
  });

  it("memberi admin seluruh menu", () => {
    const all = ADMIN_NAV.flatMap((group) => group.items.map((item) => item.href)).filter(
      (href): href is string => Boolean(href),
    );
    expect(hrefs("admin").sort()).toEqual([...all].sort());
  });

  it("menampilkan audit log hanya untuk admin", () => {
    expect(hrefs("admin")).toContain("/admin/audit-log");
    for (const role of ["receptionist", "vet", "paramedic"] as const) {
      expect(hrefs(role)).not.toContain("/admin/audit-log");
    }
  });

  it("menampilkan laporan hanya untuk admin", () => {
    expect(hrefs("admin")).toContain("/admin/laporan");
    expect(hrefs("receptionist")).not.toContain("/admin/laporan");
  });

  it("tidak menyisakan grup kosong", () => {
    for (const role of ["admin", "receptionist", "vet", "paramedic"] as const) {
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
    expect(findNavItem("/admin/pasien/klien")?.label).toBe("Klien");
    expect(findNavItem("/admin/pasien/klien/abc")?.label).toBe("Klien");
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
      "/admin/pasien/klien",
      "/admin/pasien/hewan",
    ]);
  });
});
