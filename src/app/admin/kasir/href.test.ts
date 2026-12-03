import { describe, expect, it } from "vitest";
import { kasirHref } from "./href";

describe("kasirHref", () => {
  it("selalu menulis periode, juga saat halaman pertama", () => {
    expect(kasirHref({ period: "month", value: "2026-12" })).toBe(
      "/admin/kasir?period=month&value=2026-12",
    );
  });

  it("menyertakan pencarian yang sudah dirapikan", () => {
    expect(kasirHref({ q: "  budi  ", period: "day", value: "2026-12-02" })).toBe(
      "/admin/kasir?q=budi&period=day&value=2026-12-02",
    );
  });

  it("membuang halaman 1 dan menyimpan halaman lain", () => {
    expect(kasirHref({ q: "", page: 1 })).toBe("/admin/kasir?period=day");
    expect(kasirHref({ q: "", page: 3 })).toBe("/admin/kasir?period=day&page=3");
  });

  it("meng-encode q agar parameter periode tidak rusak", () => {
    expect(kasirHref({ q: "a&b=c", period: "year", value: "2026" })).toBe(
      "/admin/kasir?q=a%26b%3Dc&period=year&value=2026",
    );
  });
});
