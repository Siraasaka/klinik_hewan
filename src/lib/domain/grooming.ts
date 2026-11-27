import { z } from "zod";
import { wibInputToIso } from "./scheduling";

/**
 * Grooming: jadwal groomer dan transisi status.
 *
 * Status hanya boleh maju:
 *   booked → in_progress → done
 *   booked → cancelled / no_show
 *   in_progress → cancelled
 * `done`, `cancelled`, dan `no_show` bersifat terminal. Server Action wajib
 * memanggil `assertGroomingTransition`; UI hanya menyembunyikan tombol.
 */

export class GroomingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GroomingError";
  }
}

export const groomingStatuses = ["booked", "in_progress", "done", "cancelled", "no_show"] as const;
export type GroomingStatus = (typeof groomingStatuses)[number];

export const GROOMING_STATUS_LABEL: Record<GroomingStatus, string> = {
  booked: "Dijadwalkan",
  in_progress: "Dikerjakan",
  done: "Selesai",
  cancelled: "Batal",
  no_show: "Tidak datang",
};

const TRANSITIONS: Record<GroomingStatus, readonly GroomingStatus[]> = {
  booked: ["in_progress", "cancelled", "no_show"],
  in_progress: ["done", "cancelled"],
  done: [],
  cancelled: [],
  no_show: [],
};

export function nextGroomingStatuses(status: GroomingStatus): readonly GroomingStatus[] {
  return TRANSITIONS[status];
}

export function canTransitionGrooming(from: GroomingStatus, to: GroomingStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function assertGroomingTransition(from: GroomingStatus, to: GroomingStatus): void {
  if (!canTransitionGrooming(from, to)) {
    throw new GroomingError(
      `Status ${GROOMING_STATUS_LABEL[from]} tidak bisa diubah menjadi ${GROOMING_STATUS_LABEL[to]}.`,
    );
  }
}

const optionalUuid = z
  .string()
  .trim()
  .refine((value) => value === "" || z.uuid().safeParse(value).success, "Pilihan tidak valid.")
  .transform((value) => (value === "" ? null : value));

/** Kosong = ikuti tarif layanan; selain itu wajib rupiah bulat. */
const optionalRupiah = z
  .string()
  .trim()
  .transform((value, ctx) => {
    if (value === "") return null;
    const amount = Number(value);
    if (!Number.isInteger(amount) || amount < 0 || !Number.isSafeInteger(amount)) {
      ctx.addIssue({ code: "custom", message: "Tarif harus rupiah bulat." });
      return z.NEVER;
    }
    return amount;
  });

const wibDateTime = z
  .string()
  .trim()
  .refine(
    (value) => {
      try {
        wibInputToIso(value);
        return true;
      } catch {
        return false;
      }
    },
    "Waktu tidak valid.",
  )
  .transform((value) => wibInputToIso(value));

export const groomingBookingSchema = z.object({
  pet_id: z.uuid("Pilih hewan."),
  service_id: optionalUuid,
  groomer_id: optionalUuid,
  scheduled_at: wibDateTime,
  price: optionalRupiah,
  notes: z.string().trim().max(1000, "Catatan maksimal 1000 karakter.").optional(),
});

export const groomingStatusSchema = z.object({
  booking_id: z.uuid("Pilih jadwal."),
  status: z.enum(groomingStatuses),
});

export type GroomingBookingInput = z.output<typeof groomingBookingSchema>;
export type GroomingStatusInput = z.output<typeof groomingStatusSchema>;
