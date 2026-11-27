import { describe, expect, it } from "vitest";
import {
  assertGroomingTransition,
  canTransitionGrooming,
  groomingBookingSchema,
  groomingStatusSchema,
  nextGroomingStatuses,
} from "./grooming";

const booking = {
  pet_id: "11111111-1111-4111-8111-111111111111",
  service_id: "22222222-2222-4222-8222-222222222222",
  groomer_id: "33333333-3333-4333-8333-333333333333",
  scheduled_at: "2026-11-28T10:30",
  price: "85000",
  notes: "  potong bulu  ",
};

describe("grooming booking schema", () => {
  it("mengubah waktu WIB menjadi instant dan merapikan teks", () => {
    const parsed = groomingBookingSchema.parse(booking);
    expect(parsed).toMatchObject({
      pet_id: booking.pet_id,
      service_id: booking.service_id,
      groomer_id: booking.groomer_id,
      scheduled_at: "2026-11-28T10:30:00+07:00",
      price: 85000,
      notes: "potong bulu",
    });
  });

  it("mengizinkan layanan, groomer, dan tarif kosong", () => {
    const parsed = groomingBookingSchema.parse({
      ...booking,
      service_id: "",
      groomer_id: "",
      price: "",
      notes: "",
    });
    expect(parsed.service_id).toBeNull();
    expect(parsed.groomer_id).toBeNull();
    expect(parsed.price).toBeNull();
  });

  it("menolak hewan, layanan, waktu, tarif, dan catatan yang tidak valid", () => {
    expect(groomingBookingSchema.safeParse({ ...booking, pet_id: "bukan-uuid" }).success).toBe(false);
    expect(groomingBookingSchema.safeParse({ ...booking, service_id: "bukan-uuid" }).success).toBe(false);
    expect(groomingBookingSchema.safeParse({ ...booking, scheduled_at: "" }).success).toBe(false);
    expect(groomingBookingSchema.safeParse({ ...booking, scheduled_at: "2026-02-31T09:00" }).success).toBe(false);
    expect(groomingBookingSchema.safeParse({ ...booking, scheduled_at: "2026-11-28 10:30" }).success).toBe(false);
    expect(groomingBookingSchema.safeParse({ ...booking, price: "-1" }).success).toBe(false);
    expect(groomingBookingSchema.safeParse({ ...booking, price: "85000.5" }).success).toBe(false);
    expect(groomingBookingSchema.safeParse({ ...booking, notes: "x".repeat(1001) }).success).toBe(false);
  });
});

describe("grooming status schema", () => {
  it("menerima status yang dikenal dan menolak status asing", () => {
    expect(
      groomingStatusSchema.safeParse({
        booking_id: booking.pet_id,
        status: "in_progress",
      }).success,
    ).toBe(true);
    expect(
      groomingStatusSchema.safeParse({
        booking_id: booking.pet_id,
        status: "selesai",
      }).success,
    ).toBe(false);
  });
});

describe("grooming transitions", () => {
  it("mengizinkan jalur booked → in_progress → done", () => {
    expect(canTransitionGrooming("booked", "in_progress")).toBe(true);
    expect(canTransitionGrooming("in_progress", "done")).toBe(true);
    expect(nextGroomingStatuses("booked")).toEqual(["in_progress", "cancelled", "no_show"]);
  });

  it("mengizinkan pembatalan dan tidak datang dari booked", () => {
    expect(canTransitionGrooming("booked", "cancelled")).toBe(true);
    expect(canTransitionGrooming("booked", "no_show")).toBe(true);
    expect(canTransitionGrooming("in_progress", "cancelled")).toBe(true);
  });

  it("menolak lompatan status dan status terminal", () => {
    expect(canTransitionGrooming("booked", "done")).toBe(false);
    expect(canTransitionGrooming("booked", "booked")).toBe(false);
    expect(canTransitionGrooming("in_progress", "no_show")).toBe(false);
    expect(nextGroomingStatuses("done")).toEqual([]);
    expect(canTransitionGrooming("cancelled", "booked")).toBe(false);
    expect(canTransitionGrooming("no_show", "in_progress")).toBe(false);
  });

  it("melempar pesan Indonesia pada transisi terlarang", () => {
    expect(() => assertGroomingTransition("booked", "done")).toThrow(
      "Status Dijadwalkan tidak bisa diubah menjadi Selesai.",
    );
    expect(() => assertGroomingTransition("in_progress", "done")).not.toThrow();
  });
});
