import { z } from "zod";
import type { VisitStatus } from "@/lib/domain/visit-status";

/**
 * Alur ringkas halaman kunjungan (gaya Krelos): Booking → Diperiksa → Selesai.
 * "Selesai" di sini = pemeriksaan beres (menunggu bayar ikut dihitung selesai).
 */
export type FlowTarget = "in_exam" | "awaiting_payment";

export function flowStep(status: VisitStatus): 0 | 1 | 2 {
  if (status === "booked" || status === "confirmed") return 0;
  if (status === "awaiting_payment" || status === "paid" || status === "completed") return 2;
  return 1;
}

const TO_EXAM: Partial<Record<VisitStatus, VisitStatus[]>> = {
  booked: ["checked_in", "triaged", "in_exam"],
  confirmed: ["checked_in", "triaged", "in_exam"],
  checked_in: ["triaged", "in_exam"],
  triaged: ["in_exam"],
};

/**
 * Urutan status legal dari `from` sampai `target`; kosong bila tidak bisa.
 * Tiap langkah tetap divalidasi server lewat aksi antrean yang sudah ada.
 */
export function flowPath(from: VisitStatus, target: FlowTarget): VisitStatus[] {
  if (target === "in_exam") return TO_EXAM[from] ?? [];
  if (from === "in_exam" || from === "treatment") return ["awaiting_payment"];
  const toExam = TO_EXAM[from];
  return toExam ? [...toExam, "awaiting_payment"] : [];
}

/** Tombol utama: Mulai saat booking, Selesai saat diperiksa, kosong bila sudah selesai/batal. */
export function flowAction(status: VisitStatus): FlowTarget | null {
  const step = flowStep(status);
  if (step === 0) return "in_exam";
  if (step === 1 && flowPath(status, "awaiting_payment").length > 0) return "awaiting_payment";
  return null;
}

/** Booking lanjutan dari halaman kunjungan (alasan = dasar pengingat, catatan = mis. "kucing galak"). */
export const followUpSchema = z
  .object({
    pet_id: z.string().uuid("Pilih hewan."),
    service_id: z.string().uuid("Pilih layanan."),
    doctor_id: z.union([z.string().uuid(), z.literal("")]).transform((v) => v || null),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pilih tanggal."),
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Pilih jam."),
    reason: z.string().trim().min(2, "Tulis alasan kunjungan.").max(300),
    notes: z.string().trim().max(500).transform((v) => v || null),
  });

export type FollowUpInput = z.output<typeof followUpSchema>;

/** Jadwal WIB → ISO; tanggal harus hari ini atau setelahnya. */
export function followUpSchedule(input: Pick<FollowUpInput, "date" | "time">, today: string, minutes: number) {
  if (input.date < today) throw new Error("Tanggal sudah lewat.");
  const start = new Date(`${input.date}T${input.time}:00+07:00`);
  return { scheduled_at: start.toISOString(), scheduled_end_at: new Date(start.getTime() + minutes * 60_000).toISOString() };
}
