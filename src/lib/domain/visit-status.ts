
export const VISIT_STATUSES = [
  "booked",
  "confirmed",
  "checked_in",
  "triaged",
  "in_exam",
  "treatment",
  "awaiting_payment",
  "paid",
  "completed",
  "cancelled",
  "no_show",
  "rescheduled",
] as const;

export type VisitStatus = (typeof VISIT_STATUSES)[number];

export const VISIT_STATUS_LABEL: Record<VisitStatus, string> = {
  booked: "Dipesan",
  confirmed: "Terkonfirmasi",
  checked_in: "Check-in",
  triaged: "Triase",
  in_exam: "Diperiksa",
  treatment: "Tindakan",
  awaiting_payment: "Menunggu bayar",
  paid: "Dibayar",
  completed: "Selesai",
  cancelled: "Dibatalkan",
  no_show: "Tidak datang",
  rescheduled: "Dijadwal ulang",
};

const TRANSITIONS: Record<VisitStatus, readonly VisitStatus[]> = {
  booked: ["confirmed", "checked_in", "cancelled", "no_show", "rescheduled"],
  confirmed: ["checked_in", "cancelled", "no_show", "rescheduled"],
  checked_in: ["triaged", "cancelled"],
  triaged: ["in_exam", "cancelled"],
  in_exam: ["treatment", "awaiting_payment", "cancelled"],
  treatment: ["awaiting_payment", "in_exam"],
  awaiting_payment: ["paid", "cancelled"],
  paid: ["completed"],
  completed: [],
  cancelled: [],
  no_show: ["rescheduled"],
  rescheduled: ["booked", "cancelled"],
};

export class InvalidTransitionError extends Error {
  constructor(
    readonly from: VisitStatus,
    readonly to: VisitStatus,
  ) {
    super(`Transisi status tidak legal: ${from} → ${to}`);
    this.name = "InvalidTransitionError";
  }
}

export function nextStatuses(from: VisitStatus): readonly VisitStatus[] {
  return TRANSITIONS[from];
}

export function canTransition(
  from: VisitStatus,
  to: VisitStatus,
  opts: { priority?: boolean; transferred?: boolean } = {},
): boolean {
  if (from === to) return false;
  if (opts.priority && from === "checked_in" && to === "in_exam") return true;
  if (opts.transferred && from === "checked_in" && to === "awaiting_payment") return true;
  return TRANSITIONS[from].includes(to);
}

export function assertTransition(
  from: VisitStatus,
  to: VisitStatus,
  opts: { priority?: boolean; transferred?: boolean } = {},
): void {
  if (!canTransition(from, to, opts)) throw new InvalidTransitionError(from, to);
}

export function isTerminal(status: VisitStatus): boolean {
  return TRANSITIONS[status].length === 0;
}

export const ACTIVE_QUEUE_STATUSES: readonly VisitStatus[] = [
  "checked_in",
  "triaged",
  "in_exam",
  "treatment",
  "awaiting_payment",
];
