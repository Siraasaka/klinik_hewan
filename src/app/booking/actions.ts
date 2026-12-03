"use server";

import { fieldErrors, text } from "@/lib/action";
import { createBookingRequest } from "@/lib/db/bookings";
import {
  listPublicBookedSlots,
  listPublicSchedule,
  listPublicTimeOff,
} from "@/lib/db/public-booking";
import {
  assertBookableDate,
  assertSlotAvailable,
  blockPastSlots,
  bookingRequestSchema,
  generateSlots,
  isSlotPast,
  SchedulingError,
  slotIso,
} from "@/lib/domain/scheduling";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { bookingRateLimitDigest } from "@/lib/db/booking-rate-limit";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { hasAuthCookie } from "@/lib/auth/session";
import { cookies, headers } from "next/headers";

export type BookingFormState = {
  ok: boolean;
  message?: string;
  reference?: string;
  errors?: Record<string, string[]>;
};

async function slotsForDate(date: string, doctorId: string) {
  const [schedule, timeOff, booked] = await Promise.all([
    listPublicSchedule(),
    listPublicTimeOff(),
    listPublicBookedSlots(date),
  ]);

  return generateSlots({
    date,
    rules: schedule.map((row) => ({ ...row, active: true })),
    timeOff,
    occupied: booked.map((row) => ({
      doctor_id: row.doctor_id,
      start: row.scheduled_at,
      end: row.scheduled_end_at,
    })),
  }).filter((slot) => slot.doctor_id === doctorId);
}

/**
 * Booking publik. Slot dihitung ulang dari database sebelum insert — pilihan
 * dari browser tidak dipercaya. Indeks unik di 0012 menjaga balapan antar
 * pengunjung yang menekan tombol pada detik yang sama.
 */
export async function createBookingAction(
  _prev: BookingFormState,
  formData: FormData,
): Promise<BookingFormState> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      message: "Booking online belum tersedia. Silakan hubungi klinik lewat WhatsApp.",
    };
  }

  const parsed = bookingRequestSchema.safeParse({
    doctor_id: formData.get("doctor_id"),
    service_id: formData.get("service_id"),
    date: formData.get("date"),
    time: formData.get("time"),
    pet_name: formData.get("pet_name"),
    species: formData.get("species"),
    client_name: formData.get("client_name"),
    phone: formData.get("phone"),
    email: formData.get("email"),
    complaint: formData.get("complaint"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: "Periksa kembali data booking.",
      errors: fieldErrors(parsed.error),
    };
  }

  const input = parsed.data;

  const requestHeaders = await headers();
  const clientIp =
    requestHeaders.get("x-real-ip") ??
    requestHeaders.get("x-forwarded-for")?.split(",").at(-1)?.trim() ??
    (process.env.NODE_ENV === "production" ? undefined : "127.0.0.1");
  if (!clientIp) {
    console.error("[booking] header IP proxy tidak tersedia");
    return { ok: false, message: "Booking sedang tidak tersedia. Silakan coba lagi nanti." };
  }

  let ipDigest: string;
  try {
    ipDigest = bookingRateLimitDigest(clientIp);
  } catch (error) {
    console.error("[booking.rate-limit]", error);
    return { ok: false, message: "Booking sedang tidak tersedia. Silakan coba lagi nanti." };
  }

  const hostname = (requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host"))
    ?.split(",")[0]
    ?.trim()
    .split(":")[0];

  const captchaOk = await verifyTurnstile({
    token: text(formData, "cf-turnstile-response") || null,
    hostname,
    remoteIp: clientIp,
  });
  if (!captchaOk) {
    return {
      ok: false,
      message: "Verifikasi keamanan gagal. Muat ulang halaman lalu coba lagi.",
    };
  }

  let start: string;

  try {
    assertBookableDate(input.date);
    start = slotIso(input.date, input.time);
  } catch (error) {
    if (error instanceof SchedulingError) return { ok: false, message: error.message };
    throw error;
  }

  if (isSlotPast(start)) {
    return { ok: false, message: "Waktu tersebut sudah lewat. Silakan pilih jam lain." };
  }

  let end: string;
  try {
    const slots = blockPastSlots(await slotsForDate(input.date, input.doctor_id));
    end = assertSlotAvailable(slots, input.doctor_id, start).end;
  } catch (error) {
    if (error instanceof SchedulingError) return { ok: false, message: error.message };
    console.error("[booking.create] slot", error);
    return { ok: false, message: "Gagal memeriksa ketersediaan. Coba lagi." };
  }

  try {
    const reference = await createBookingRequest(
      {
        doctor_id: input.doctor_id,
        service_id: input.service_id,
        scheduled_at: start,
        scheduled_end_at: end,
        pet_name: input.pet_name,
        species: input.species,
        client_name: input.client_name,
        phone: input.phone,
        email: input.email,
        complaint: input.complaint,
      },
      ipDigest,
      hasAuthCookie((await cookies()).getAll()),
    );

    return {
      ok: true,
      reference,
      message:
        "Permintaan booking diterima. Simpan nomor rujukan ini — resepsionis akan " +
        "mengonfirmasi lewat WhatsApp.",
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (
      message.includes("Terlalu banyak") ||
      message.includes("sudah diambil") ||
      message.includes("tidak ada pada jadwal") ||
      message.includes("tidak praktik") ||
      message.includes("jendela booking") ||
      message.includes("terlalu dekat")
    ) {
      return { ok: false, message };
    }
    console.error("[booking.create]", error);
    return {
      ok: false,
      message: "Gagal mengirim permintaan booking. Coba lagi atau hubungi klinik.",
    };
  }
}
