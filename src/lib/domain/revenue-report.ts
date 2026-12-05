import { z } from "zod";
import type { StaffRole } from "@/lib/nav";

export const revenueReportDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal harus berformat YYYY-MM-DD");
export const revenueReportMonthSchema = z.string().regex(/^\d{4}-\d{2}$/, "Bulan harus berformat YYYY-MM");
export const revenueReportYearSchema = z.string().regex(/^\d{4}$/, "Tahun harus berformat YYYY");

export function assertRevenueReportDate(value: string): string {
  const parsed = revenueReportDateSchema.safeParse(value);
  if (!parsed.success) throw new Error("Tanggal laporan tidak valid.");
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new Error("Tanggal laporan tidak valid.");
  }
  return value;
}

export function assertRevenueReportMonth(value: string): string {
  if (!revenueReportMonthSchema.safeParse(value).success) throw new Error("Bulan laporan tidak valid.");
  const [year, month] = value.split("-").map(Number);
  if (month < 1 || month > 12) throw new Error("Bulan laporan tidak valid.");
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function assertRevenueReportYear(value: string): string {
  if (!revenueReportYearSchema.safeParse(value).success) throw new Error("Tahun laporan tidak valid.");
  const year = Number(value);
  if (year < 2000 || year > 2100) throw new Error("Tahun laporan tidak valid.");
  return value;
}

export function addOneMonth(value: string): string {
  const [year, month] = assertRevenueReportMonth(value).split("-").map(Number);
  return month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, "0")}`;
}

export function canViewRevenueReport(role: StaffRole): boolean {
  return role === "admin";
}

export function assertRevenueAmount(value: number): number {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error("Nominal pembayaran tidak valid.");
  return value;
}

export function sumRevenue(amounts: readonly number[]): number {
  return amounts.reduce((total, amount) => total + assertRevenueAmount(amount), 0);
}
