import { describe, expect, it } from "vitest";
import {
  assertTransition,
  canTransition,
  InvalidTransitionError,
  isTerminal,
  nextStatuses,
} from "./visit-status";

describe("visit state machine", () => {
  it("mengizinkan alur normal satu kunjungan", () => {
    const path = [
      "booked",
      "confirmed",
      "checked_in",
      "triaged",
      "in_exam",
      "treatment",
      "awaiting_payment",
      "paid",
      "completed",
    ] as const;

    for (let i = 0; i < path.length - 1; i++) {
      expect(canTransition(path[i], path[i + 1])).toBe(true);
    }
  });

  it("menolak lompatan yang tidak sah", () => {
    expect(canTransition("booked", "in_exam")).toBe(false);
    expect(canTransition("checked_in", "paid")).toBe(false);
    expect(() => assertTransition("booked", "paid")).toThrow(InvalidTransitionError);
  });

  it("mengizinkan pasien darurat melompat ke pemeriksaan", () => {
    expect(canTransition("checked_in", "in_exam")).toBe(false);
    expect(canTransition("checked_in", "in_exam", { priority: true })).toBe(true);
  });

  it("menolak transisi ke status yang sama", () => {
    expect(canTransition("paid", "paid")).toBe(false);
  });

  it("menandai status akhir", () => {
    expect(isTerminal("completed")).toBe(true);
    expect(isTerminal("cancelled")).toBe(true);
    expect(isTerminal("paid")).toBe(false);
    expect(nextStatuses("completed")).toEqual([]);
  });

  it("boleh menjadwalkan ulang pasien yang tidak datang", () => {
    expect(canTransition("no_show", "rescheduled")).toBe(true);
    expect(canTransition("rescheduled", "booked")).toBe(true);
  });
});
