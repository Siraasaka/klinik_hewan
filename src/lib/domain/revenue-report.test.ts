import { describe, expect, it } from "vitest";
import {
  addOneMonth,
  assertRevenueAmount,
  assertRevenueReportDate,
  assertRevenueReportMonth,
  assertRevenueReportYear,
  canViewRevenueReport,
  sumRevenue,
} from "./revenue-report";

describe("laporan pendapatan", () => {
  it("hanya admin yang boleh melihat laporan", () => {
    expect(canViewRevenueReport("admin")).toBe(true);
    expect(canViewRevenueReport("receptionist")).toBe(false);
    expect(canViewRevenueReport("vet")).toBe(false);
    expect(canViewRevenueReport("paramedic")).toBe(false);
  });

  it("memvalidasi tanggal kalender dan nominal rupiah", () => {
    expect(assertRevenueReportDate("2026-11-27")).toBe("2026-11-27");
    expect(() => assertRevenueReportDate("2026-02-30")).toThrow();
    expect(() => assertRevenueReportDate("27-11-2026")).toThrow();
    expect(assertRevenueReportMonth("2026-11")).toBe("2026-11");
    expect(addOneMonth("2026-12")).toBe("2027-01");
    expect(() => assertRevenueReportMonth("2026-13")).toThrow();
    expect(assertRevenueReportYear("2026")).toBe("2026");
    expect(() => assertRevenueReportYear("26")).toThrow();
    expect(() => assertRevenueReportYear("1999")).toThrow();
    expect(assertRevenueAmount(125_000)).toBe(125_000);
    expect(() => assertRevenueAmount(-1)).toThrow();
    expect(() => assertRevenueAmount(100.5)).toThrow();
    expect(sumRevenue([100_000, 25_000])).toBe(125_000);
  });
});
