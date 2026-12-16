
import { z } from "zod";
import type { StaffRole } from "@/lib/nav";
import { canTransition, nextStatuses, type VisitStatus } from "./visit-status";

export class QueueError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "QueueError";
  }
}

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

export function sortQueue(rows: readonly QueueRow[]): QueueRow[] {
  return [...rows].sort((a, b) => {
    if (a.priority !== b.priority) return a.priority ? -1 : 1;
    return a.queue_number - b.queue_number;
  });
}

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

export function requiresPriority(complaint: string | null | undefined): boolean {
  if (!complaint) return false;
  const lower = complaint.toLowerCase();
  return PRIORITY_TRIGGERS.some((trigger) => lower.includes(trigger));
}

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

export const quickVitalsSchema = z
  .object({
    weight_kg: vitalNumber(0.01, 200, "Berat 0,01–200 kg"),
    temperature_c: vitalNumber(20, 50, "Suhu tubuh 20–50 °C"),
  })
  .refine((v) => v.weight_kg !== null || v.temperature_c !== null, { message: "Isi berat atau suhu.", path: ["weight_kg"] });

export function assertPriorityRequired(complaint: string | null, priority: boolean): void {
  if (requiresPriority(complaint) && !priority) {
    throw new QueueError("Keluhan ini termasuk darurat. Tandai prioritas.");
  }
}

const INTAKE_ROLES: readonly StaffRole[] = ["admin", "receptionist"];
const CLINICAL_ROLES: readonly StaffRole[] = ["admin", "vet", "paramedic"];
const ALL_STAFF: readonly StaffRole[] = ["admin", "receptionist", "vet", "paramedic"];

export function requiredRoles(from: VisitStatus, to: VisitStatus): readonly StaffRole[] {
  if (to === "triaged") return ALL_STAFF;
  if (to === "cancelled" || to === "no_show" || to === "rescheduled") return INTAKE_ROLES;
  if (to === "paid" || to === "completed") return INTAKE_ROLES;
  if (to === "awaiting_payment" && from !== "in_exam" && from !== "treatment") {
    return INTAKE_ROLES;
  }
  return CLINICAL_ROLES;
}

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