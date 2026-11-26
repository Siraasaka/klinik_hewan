import { z } from "zod";

export const vaccinationSchema = z.object({
  pet_id: z.string().uuid("Hewan wajib dipilih."),
  program_id: z.string().uuid("Program vaksin wajib dipilih."),
  administered_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid."),
  batch_id: z.string().uuid().optional().or(z.literal("")),
  certificate_number: z.string().trim().max(100, "Nomor sertifikat terlalu panjang.").optional(),
  notes: z.string().trim().max(1000, "Catatan terlalu panjang.").optional(),
});

export function vaccinationDate(value: string): Date {
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new Error("Tanggal vaksin tidak valid.");
  }
  return date;
}
