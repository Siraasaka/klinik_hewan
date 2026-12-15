/**
 * Domain antrean — tanpa I/O.
 *
 * Urutan antrean: priority dulu (darurat), lalu queue_number.
 * Aloksi nomor antrean dilakukan di DB layer (src/lib/db/queue.ts)
 * dengan retry pada unique (queue_date, queue_number) — lihat komentar di sana.
 *
 * Aturan prioritas wajib true: kejang, sesak, atau perdarahan.
 * Validasi triase: rentang tanda vital sesuai CHECK di tabel vitals.
 */

import { z } from "zod";
import type { StaffRole } from "@/lib/nav";
import { canTransition, nextStatuses, type VisitStatus } from "./visit-status";

export class QueueError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "QueueError";
  }
}

/** Baris antrean yang sudah ada di database (tanpa kolom yang tidak perlu). */
export type QueueRow = {
  id: string;
  queue_number: number;
  queue_date: string;
  status: string;
  priority: boolean;
  chief_complaint: string | null;
  checked_in_at: string | null;
  pet_id: string;
  service_id: string | null;
  service_name: string | null;
  service_category: string | null;
  pet_name: string;
  species: string;
  client_name: string;
  client_phone: string;
  doctor_name: string | null;
};

/** Urutkan antrean: darurat dulu, lalu nomor terkecil. */
export function sortQueue(rows: readonly QueueRow[]): QueueRow[] {
  return [...rows].sort((a, b) => {
    if (a.priority !== b.priority) return a.priority ? -1 : 1;
    return a.queue_number - b.queue_number;
  });
}

/**
 * Satu slot panel "Sedang dilayani" di antrean. Pemeriksaan punya halaman
 * sendiri (/admin/pemeriksaan), jadi panel mendahulukan pasien yang sudah
 * dipanggil tetapi BELUM diisi tanda vital — tanpa ini pasien yang sedang
 * diperiksa menahan panel dan pasien berikutnya tidak bisa ditriase.
 * `vitalsDone` = id kunjungan yang sudah punya tanda vital.
 */
export function selectActiveQueueRow(
  rows: readonly QueueRow[],
  vitalsDone: ReadonlySet<string> = new Set(),
): QueueRow | null {
  const needsTriage = rows.find((row) => row.status === "triaged" && !vitalsDone.has(row.id));
  if (needsTriage) return needsTriage;
  for (const status of ["in_exam", "treatment", "triaged"] as const) {
    const row = rows.find((candidate) => candidate.status === status);
    if (row) return row;
  }
  return null;
}

/**
 * Keluhan yang memaksa prioritas true. Pencocokan longgar (substring,
 * case-insensitive) agar staf tidak perlu tahu kata kunci tepat.
 */
export const PRIORITY_TRIGGERS: readonly string[] = [
  "kejang",
  "sesak",
  "perdarahan",
  "pendarahan",
  "gagal napas",
  "pingsan",
  "syok",
  "demam tinggi",
  "luka bakar",
];

/** true bila keluhan mengandung gejala darurat. */
export function requiresPriority(complaint: string | null | undefined): boolean {
  if (!complaint) return false;
  const lower = complaint.toLowerCase();
  return PRIORITY_TRIGGERS.some((trigger) => lower.includes(trigger));
}

/** Tanda vital sesuai CHECK di tabel vitals. */
export type VitalInput = {
  temperature_c: string;
  heart_rate: string;
  respiratory_rate: string;
  weight_kg: string;
  body_condition_score: string;
  mucous_membrane: string | null;
  capillary_refill_time: string | null;
  pain_score: string | null;
  notes: string | null;
};

const vitalNumber = (min: number, max: number, message: string) =>
  z
    .string()
    .trim()
    .transform((value) => (value === "" ? null : Number(value.replace(",", "."))))
    .refine(
      (value) => value === null || (Number.isFinite(value) && value >= min && value <= max),
      message,
    );

/** Tanda vital inti wajib diisi (tidak boleh kosong). */
const requiredVital = (min: number, max: number, message: string) =>
  z
    .string()
    .trim()
    .min(1, "Wajib diisi")
    .transform((value) => Number(value.replace(",", ".")))
    .refine((value) => Number.isFinite(value) && value >= min && value <= max, message);

const temperatureSchema = requiredVital(20, 50, "Suhu tubuh 20–50 °C");
const heartRateSchema = requiredVital(1, 999, "Denyut jantung 1–999 bpm");
const respiratoryRateSchema = requiredVital(1, 999, "Frekuensi napas 1–999 per menit");
const weightSchema = requiredVital(0.01, 200, "Berat 0,01–200 kg");
const bcsSchema = requiredVital(1, 9, "BCS 1–9");
const crtSchema = vitalNumber(0.1, 5.0, "CRT 0,1–5,0 detik");
const painSchema = vitalNumber(0, 4, "Skala nyeri 0–4");

const optionalTextVital = (max: number) =>
  z
    .string()
    .trim()
    .transform((value) => (value === "" ? null : value))
    .refine((value) => value === null || value.length <= max, `Maksimal ${max} karakter`);

export const triageSchema = z.object({
  temperature_c: temperatureSchema,
  heart_rate: heartRateSchema,
  respiratory_rate: respiratoryRateSchema,
  weight_kg: weightSchema,
  body_condition_score: bcsSchema,
  mucous_membrane: optionalTextVital(60),
  capillary_refill_time: crtSchema,
  pain_score: painSchema,
  notes: optionalTextVital(300),
});

export type TriageInput = z.output<typeof triageSchema>;

/** Berat & suhu cepat dari halaman kunjungan; boleh salah satu. */
export const quickVitalsSchema = z
  .object({
    weight_kg: vitalNumber(0.01, 200, "Berat 0,01–200 kg"),
    temperature_c: vitalNumber(20, 50, "Suhu tubuh 20–50 °C"),
  })
  .refine((v) => v.weight_kg !== null || v.temperature_c !== null, { message: "Isi berat atau suhu.", path: ["weight_kg"] });

/** Validasi: prioritas wajib true bila keluhan mengandung gejala darurat. */
export function assertPriorityRequired(complaint: string | null, priority: boolean): void {
  if (requiresPriority(complaint) && !priority) {
    throw new QueueError("Keluhan ini termasuk darurat. Tandai prioritas.");
  }
}

const INTAKE_ROLES: readonly StaffRole[] = ["admin", "receptionist"];
const CLINICAL_ROLES: readonly StaffRole[] = ["admin", "vet", "paramedic"];
const ALL_STAFF: readonly StaffRole[] = ["admin", "receptionist", "vet", "paramedic"];

/**
 * Peran minimum per transisi. "Panggil" (checked_in → triaged) boleh
 * resepsionis; triase klinis (dengan tanda vital) ditangani aksi terpisah yang
 * hanya untuk dokter/paramedis. Pemeriksaan/tindakan wajib klinis; batal,
 * bayar, dan selesai boleh resepsionis.
 */
export function requiredRoles(from: VisitStatus, to: VisitStatus): readonly StaffRole[] {
  if (to === "triaged") return ALL_STAFF;
  if (to === "cancelled" || to === "no_show" || to === "rescheduled") return INTAKE_ROLES;
  if (to === "paid" || to === "completed") return INTAKE_ROLES;
  if (to === "awaiting_payment" && from !== "in_exam" && from !== "treatment") {
    return INTAKE_ROLES;
  }
  return CLINICAL_ROLES;
}

/**
 * Transisi yang legal untuk peran ini. Termasuk lompatan darurat
 * checked_in → in_exam bila priority true. Hanya untuk menentukan tombol yang
 * ditampilkan; server tetap memvalidasi ulang.
 */
export function availableTransitions(
  from: VisitStatus,
  role: StaffRole,
  priority: boolean,
): VisitStatus[] {
  const candidates = new Set<VisitStatus>(nextStatuses(from));
  if (canTransition(from, "in_exam", { priority })) candidates.add("in_exam");

  return [...candidates].filter(
    (to) => canTransition(from, to, { priority }) && requiredRoles(from, to).includes(role),
  );
}

/**
 * Transisi yang ditampilkan di halaman antrean. Pemeriksaan dan tindakan
 * (mulai periksa, lanjut ke tindakan) dijalankan dari halaman periksa;
 * antrean hanya memanggil, membatalkan, lompat darurat, dan menyelesaikan
 * pemeriksaan. Server tetap memvalidasi ulang lewat `availableTransitions`.
 */
export function antreanTransitions(
  from: VisitStatus,
  role: StaffRole,
  priority: boolean,
): VisitStatus[] {
  return availableTransitions(from, role, priority).filter((to) => {
    if (to === "treatment") return false;
    if (to === "in_exam" && from !== "checked_in") return false;
    return true;
  });
}

/** Label tombol aksi per status tujuan (bahasa Indonesia). */
export const TRANSITION_LABEL: Record<VisitStatus, string> = {
  booked: "Pesan",
  confirmed: "Konfirmasi",
  checked_in: "Check-in",
  triaged: "Triase",
  in_exam: "Periksa",
  treatment: "Tindakan",
  awaiting_payment: "Selesai periksa",
  paid: "Lunas",
  completed: "Selesai",
  cancelled: "Batal",
  no_show: "Tidak datang",
  rescheduled: "Jadwal ulang",
};