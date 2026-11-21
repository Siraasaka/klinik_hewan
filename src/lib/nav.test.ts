import { describe, expect, it } from "vitest";
import { ADMIN_NAV, findNavItem, visibleNav, type StaffRole } from "./nav";

const hrefs = (role: StaffRole) =>
  visibleNav(role).flatMap((group) => group.items.map((item) => item.href));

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

  it("menyembunyikan rekam medis dari resepsionis", () => {
    expect(hrefs("receptionist")).not.toContain("/admin/medis");
    expect(hrefs("vet")).toContain("/admin/medis");
  });

  it("memberi owner seluruh menu", () => {
    const owner = hrefs("owner");
    const all = ADMIN_NAV.flatMap((group) => group.items.map((item) => item.href));
    expect(owner.sort()).toEqual(all.sort());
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
});
