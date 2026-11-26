"use server";

import { fieldErrors, isDuplicate } from "@/lib/action";
import { insertBookingRequest } from "@/lib/db/bookings";
import {
  listPublicBookedSlots,
  listPublicSchedule,
  listPublicTimeOff,
} from "@/lib/db/public-booking";
import {
  assertBookableDate,
  assertSlotAvailable,
  blockPastSlots,
  bookingReference,
  bookingRequestSchema,
  generateSlots,
  isSlotPast,
  SchedulingError,
  slotIso,
} from "@/lib/domain/scheduling";
import { isSupabaseConfigured } from "@/lib/supabase/client";

export type BookingFormState = {
  ok: boolean;
  message?: string;
  reference?: string;
  errors?: Record<string, string[]>;
};

function isReferenceCollision(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("message" in error)) return false;
  return String((error as { message?: unknown }).message).includes(
    "booking_requests_reference_key",
  );
}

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
    owner_name: formData.get("owner_name"),
    phone: formData.get("phone"),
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

  const payload = {
    doctor_id: input.doctor_id,
    service_id: input.service_id,
    scheduled_at: start,
    scheduled_end_at: end,
    pet_name: input.pet_name,
    species: input.species,
    owner_name: input.owner_name,
    phone: input.phone,
    complaint: input.complaint,
  };

  let reference = "";
  let saved = false;

  for (let attempt = 0; attempt < 2 && !saved; attempt += 1) {
    reference = bookingReference(input.date);
    try {
      await insertBookingRequest({ ...payload, reference });
      saved = true;
    } catch (error) {
      if (isDuplicate(error) && isReferenceCollision(error)) continue;
      if (isDuplicate(error)) {
        return {
          ok: false,
          message: "Slot tersebut baru saja diambil orang lain. Silakan pilih jam lain.",
        };
      }
      console.error("[booking.create]", error);
      return {
        ok: false,
        message: "Gagal mengirim permintaan booking. Coba lagi atau hubungi klinik.",
      };
    }
  }

  if (!saved) {
    return { ok: false, message: "Gagal membuat nomor booking. Silakan coba lagi." };
  }

  return {
    ok: true,
    reference,
    message:
      "Permintaan booking diterima. Simpan nomor rujukan ini — resepsionis akan " +
      "mengonfirmasi lewat WhatsApp.",
  };
}
