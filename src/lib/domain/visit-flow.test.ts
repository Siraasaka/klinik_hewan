import { describe, expect, it } from "vitest";
import { canTransition } from "./visit-status";
import { flowAction, flowPath, flowStep, followUpSchedule, followUpSchema } from "./visit-flow";

describe("flowStep", () => {
  it("booking, diperiksa, selesai", () => {
    expect(flowStep("confirmed")).toBe(0);
    expect(flowStep("triaged")).toBe(1);
    expect(flowStep("awaiting_payment")).toBe(2);
    expect(flowStep("completed")).toBe(2);
  });
});

describe("flowPath", () => {
  it("booking sampai selesai lewat semua langkah", () => {
    expect(flowPath("confirmed", "awaiting_payment")).toEqual(["checked_in", "triaged", "in_exam", "awaiting_payment"]);
    expect(flowPath("treatment", "awaiting_payment")).toEqual(["awaiting_payment"]);
  });
  it("tiap langkah legal menurut state machine", () => {
    for (const from of ["booked", "confirmed", "checked_in", "triaged", "in_exam", "treatment"] as const) {
      let at: string = from;
      for (const to of flowPath(from, "awaiting_payment")) {
        expect(canTransition(at as never, to)).toBe(true);
        at = to;
      }
    }
  });
  it("status akhir/batal tidak punya jalur", () => {
    expect(flowPath("cancelled", "awaiting_payment")).toEqual([]);
    expect(flowPath("paid", "in_exam")).toEqual([]);
    expect(flowAction("paid")).toBeNull();
    expect(flowAction("cancelled")).toBeNull();
    expect(flowAction("booked")).toBe("in_exam");
    expect(flowAction("in_exam")).toBe("awaiting_payment");
  });
});

describe("followUp", () => {
  const ok = {
    pet_id: "11111111-1111-4111-8111-111111111111",
    service_id: "22222222-2222-4222-8222-222222222222",
    doctor_id: "",
    date: "2026-12-18",
    time: "09:30",
    reason: "Vaksin tahunan",
    notes: "",
  };
  it("valid, dokter & catatan kosong jadi null", () => {
    const r = followUpSchema.parse(ok);
    expect(r.doctor_id).toBeNull();
    expect(r.notes).toBeNull();
  });
  it("tolak tanpa alasan / jam jelek", () => {
    expect(followUpSchema.safeParse({ ...ok, reason: " " }).success).toBe(false);
    expect(followUpSchema.safeParse({ ...ok, time: "25:00" }).success).toBe(false);
  });
  it("jadwal WIB dan tolak tanggal lampau", () => {
    expect(followUpSchedule(ok, "2026-12-16", 30)).toEqual({
      scheduled_at: "2026-12-18T02:30:00.000Z",
      scheduled_end_at: "2026-12-18T03:00:00.000Z",
    });
    expect(() => followUpSchedule({ ...ok, date: "2026-12-15" }, "2026-12-16", 30)).toThrow();
  });
});
