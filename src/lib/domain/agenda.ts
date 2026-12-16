import { addDays, weekdayOfDate } from "@/lib/domain/scheduling";
import { SERVICE_CATEGORIES, type ServiceCategory } from "@/lib/domain/service";
import type { VisitStatus } from "@/lib/domain/visit-status";

export type AgendaState = "booking" | "datang" | "selesai";

export function agendaState(status: VisitStatus): AgendaState {
  if (status === "booked" || status === "confirmed") return "booking";
  if (status === "awaiting_payment" || status === "paid" || status === "completed") return "selesai";
  return "datang";
}

export const DEFAULT_SERVICE_COLORS: Record<ServiceCategory, string> = {
  konsultasi: "#3f9e5a",
  vaksin: "#e3b53f",
  grooming: "#429bcf",
  bedah: "#e3762c",
  laboratorium: "#8c6bbf",
  rawat_inap: "#d0566c",
  penitipan: "#6f8f8a",
  lainnya: "#8a8178",
};

const HEX = /^#[0-9a-f]{6}$/i;

export function serviceColors(saved: unknown): Record<ServiceCategory, string> {
  const out = { ...DEFAULT_SERVICE_COLORS };
  if (saved && typeof saved === "object") {
    for (const key of Object.keys(SERVICE_CATEGORIES) as ServiceCategory[]) {
      const value = (saved as Record<string, unknown>)[key];
      if (typeof value === "string" && HEX.test(value)) out[key] = value.toLowerCase();
    }
  }
  return out;
}

export function textOn(hex: string): "#ffffff" | "#1f1a16" {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const l = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  return l < 0.4 ? "#ffffff" : "#1f1a16";
}

export function weekStart(date: string): string {
  return addDays(date, -((weekdayOfDate(date) + 6) % 7));
}

export function parseDateParam(value: string | undefined, fallback: string): string {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : fallback;
}
