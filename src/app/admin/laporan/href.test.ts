import { describe, expect, it } from "vitest";
import { laporanExportHref, laporanHref } from "./href";

describe("laporanHref", () => {
  it("menulis mode dan parameter periode yang sesuai", () => {
    expect(laporanHref({ mode: "month", value: "2026-11" })).toBe(
      "/admin/laporan?mode=month&month=2026-11",
    );
    expect(laporanHref({ mode: "year", value: "2026" })).toBe(
      "/admin/laporan?mode=year&year=2026",
    );
    expect(laporanHref({ mode: "day", value: "2026-11-05" })).toBe(
      "/admin/laporan?mode=day&date=2026-11-05",
    );
  });

  it("menyertakan pencarian dan filter yang aktif", () => {
    expect(
      laporanHref({
        mode: "month",
        value: "2026-11",
        q: "  qris  ",
        service: "s1",
        doctor: "d1",
      }),
    ).toBe("/admin/laporan?mode=month&month=2026-11&q=qris&service=s1&doctor=d1");
  });

  it("meng-encode nilai agar parameter lain tidak rusak", () => {
    expect(laporanHref({ mode: "month", value: "2026-11", q: "a&b=c" })).toBe(
      "/admin/laporan?mode=month&month=2026-11&q=a%26b%3Dc",
    );
  });
});

describe("laporanExportHref", () => {
  it("menunjuk route ekspor dengan filter yang sama", () => {
    expect(
      laporanExportHref("pdf", { mode: "year", value: "2026", q: "vaksin" }),
    ).toBe("/api/admin/laporan/pendapatan.pdf?mode=year&year=2026&q=vaksin");
    expect(laporanExportHref("csv", { mode: "day", value: "2026-11-05" })).toBe(
      "/api/admin/laporan/pendapatan.csv?mode=day&date=2026-11-05",
    );
  });
});
