import { z } from "zod";

/** Contoh nilai untuk pratinjau; kunci = placeholder {{key}} di body. */
export const TEMPLATE_SAMPLES: Record<string, string> = {
  client_name: "Budi",
  pet_name: "Milo",
  date: "Senin, 1 Des",
  time: "10.00",
  vaccine_name: "Rabies",
  due_date: "5 Des 2026",
  invoice_number: "INV-20261201-0001",
  amount: "Rp 225.000",
  days: "3",
  note: "Makan lahap, sudah minum obat pagi.",
};

/** Variabel yang boleh dipakai tiap template (sesuai data yang diisi worker). */
export const TEMPLATE_VARIABLES: Record<string, string[]> = {
  booking_confirmed: ["client_name", "pet_name", "date", "time"],
  visit_reminder_h1: ["client_name", "pet_name", "date", "time"],
  vaccine_due: ["client_name", "pet_name", "vaccine_name", "due_date"],
  boarding_update: ["client_name", "pet_name", "note"],
  invoice_due: ["client_name", "pet_name", "invoice_number", "amount"],
  visit_followup: ["client_name", "pet_name", "days"],
};

export function templateVariables(key: string, body: string): string[] {
  const used = [...body.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]);
  return [...new Set([...(TEMPLATE_VARIABLES[key] ?? []), ...used])];
}

/** Isi placeholder; dipakai worker/enqueue dan pratinjau. */
export function renderTemplate(body: string, values: Record<string, string>): string {
  return body.replace(/\{\{(\w+)\}\}/g, (all, key: string) => values[key] ?? all);
}

export function templateSchema(key: string) {
  const allowed = new Set(TEMPLATE_VARIABLES[key] ?? []);
  return z.object({
    title: z.string().trim().min(1, "Judul wajib diisi.").max(120),
    body: z
      .string()
      .trim()
      .min(1, "Isi pesan wajib diisi.")
      .max(1000, "Maksimal 1000 karakter.")
      .refine(
        (body) => allowed.size === 0 || [...body.matchAll(/\{\{(\w+)\}\}/g)].every((m) => allowed.has(m[1])),
        "Ada variabel yang tidak dikenal.",
      ),
    active: z.boolean(),
  });
}
