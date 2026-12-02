import { z } from "zod";
import { PET_SPECIES, emailSchema, isValidPhone, normalizePhone } from "./patient";

/**
 * Domain jadwal dokter dan slot booking. Tanpa I/O.
 *
 * Slot tidak disimpan sebagai baris. Slot dihitung dari `doctor_schedules`
 * (template mingguan) lalu dikurangi jam libur (`staff_time_off`) dan slot yang
 * sudah terisi (kunjungan aktif + permintaan booking tertunda).
 *
 * Semua waktu memakai zona WIB (UTC+7): klinik melayani satu zona dan Indonesia
 * tidak punya daylight saving, sehingga offset tetap bisa dipakai sebagai
 * konstanta — tanpa `Intl`, hasilnya sama di server maupun di test.
 */

const WIB = "+07:00";
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;

/** Jendela booking: hari ini sampai hari ke-n, inklusif. */
export const BOOKING_WINDOW_DAYS = 60;

export const WEEKDAY_LABEL = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
] as const;

export class SchedulingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SchedulingError";
  }
}

/** Jadwal mingguan dokter (satu baris `doctor_schedules`). */
export type ScheduleRule = {
  id: string;
  staff_id: string;
  weekday: number;
  start_time: string;
  end_time: string;
  slot_minutes: number;
  active: boolean;
};

/** Jam libur/izin (satu baris `staff_time_off`). */
export type TimeOff = {
  staff_id: string;
  starts_at: string;
  ends_at: string;
};

/** Slot yang sudah terisi — rentang, bukan titik, agar tumpang tindih ketahuan. */
export type OccupiedSlot = {
  doctor_id: string;
  start: string;
  end: string;
};

export type Slot = {
  doctor_id: string;
  start: string;
  end: string;
  available: boolean;
};

/** Tanggal hari ini menurut jam klinik (WIB), format YYYY-MM-DD. */
export function todayWib(now: Date = new Date()): string {
  return new Date(now.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

/** Validasi tanggal kalender. `2026-02-30` ditolak, bukan dinormalisasi diam-diam. */
function parseDate(value: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new SchedulingError("Tanggal tidak valid.");
  }
  const ms = Date.parse(`${value}T00:00:00Z`);
  if (Number.isNaN(ms)) throw new SchedulingError("Tanggal tidak valid.");
  if (new Date(ms).toISOString().slice(0, 10) !== value) {
    throw new SchedulingError("Tanggal tidak valid.");
  }
  return ms;
}

/** Jam dalam format HH:MM (dua digit, 00:00–23:59) → menit sejak tengah malam. */
function parseClock(value: string): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!match) throw new SchedulingError("Jam harus berformat HH:MM.");
  return Number(match[1]) * 60 + Number(match[2]);
}

function clockLabel(minutes: number): string {
  const hour = String(Math.floor(minutes / 60)).padStart(2, "0");
  const minute = String(minutes % 60).padStart(2, "0");
  return `${hour}:${minute}`;
}

/** ISO instan ber-waktu-wib untuk (tanggal, menit sejak tengah malam). */
function isoAt(date: string, minutes: number): string {
  return `${date}T${clockLabel(minutes)}:00${WIB}`;
}

function instant(value: string, label: string): number {
  const ms = Date.parse(value);
  if (Number.isNaN(ms)) throw new SchedulingError(`${label} tidak valid.`);
  return ms;
}

/** Hari dalam seminggu (0 = Minggu) dari tanggal kalender. */
export function weekdayOfDate(date: string): number {
  return new Date(parseDate(date)).getUTCDay();
}

/** Rentang satu hari WIB sebagai ISO, untuk filter slot terisi. */
export function dayRange(date: string): { from: string; to: string } {
  const start = parseDate(date);
  const next = new Date(start + DAY_MS).toISOString().slice(0, 10);
  return { from: `${date}T00:00:00${WIB}`, to: `${next}T00:00:00${WIB}` };
}

/** Granularitas filter periode di halaman kasir. */
export const PERIOD_GRANULARITIES = ["day", "month", "year"] as const;
export type PeriodGranularity = (typeof PERIOD_GRANULARITIES)[number];

export const PERIOD_LABEL: Record<PeriodGranularity, string> = {
  day: "Harian",
  month: "Bulanan",
  year: "Tahunan",
};

/**
 * Rentang satu periode sebagai ISO WIB, `to` eksklusif — bentuk yang sama dengan
 * `dayRange` sehingga bisa langsung dibandingkan dengan `created_at` invoice.
 * Melempar `SchedulingError` bila nilai (dari URL) tidak cocok dengan granularitasnya.
 */
export function periodRange(
  period: PeriodGranularity,
  value: string,
): { from: string; to: string } {
  if (period === "day") return dayRange(value);

  let from: string;
  let to: string;
  if (period === "month") {
    const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(value);
    if (!match) throw new SchedulingError("Bulan tidak valid.");
    const month = Number(match[2]);
    from = `${value}-01`;
    to =
      month === 12
        ? `${Number(match[1]) + 1}-01-01`
        : `${match[1]}-${String(month + 1).padStart(2, "0")}-01`;
  } else {
    const match = /^(\d{4})$/.exec(value);
    if (!match) throw new SchedulingError("Tahun tidak valid.");
    from = `${value}-01-01`;
    to = `${Number(value) + 1}-01-01`;
  }
  // Arithmetika tahun aneh (mis. 0026 → "27-01-01") harus tolak, bukan 500.
  parseDate(from);
  parseDate(to);
  return { from: `${from}T00:00:00${WIB}`, to: `${to}T00:00:00${WIB}` };
}

/**
 * Sesuaikan nilai input periode dengan granularitas baru saat pengguna berpindah
 * harian ↔ bulanan ↔ tahunan (2026-12-02 → 2026-12 → 2026). Nilai rusak → hari ini.
 */
export function fitPeriodValue(period: PeriodGranularity, value: string): string {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? value
    : /^\d{4}-\d{2}$/.test(value)
      ? `${value}-01`
      : /^\d{4}$/.test(value)
        ? `${value}-01-01`
        : todayWib();
  if (period === "day") return date;
  return period === "month" ? date.slice(0, 7) : date.slice(0, 4);
}

/** ISO instan awal slot dari tanggal (YYYY-MM-DD) dan jam (HH:MM). */
export function slotIso(date: string, time: string): string {
  parseDate(date);
  return isoAt(date, parseClock(time));
}

/** Lempar `SchedulingError` bila tanggal di luar jendela booking. */
export function assertBookableDate(date: string, now: Date = new Date()): void {
  const day = parseDate(date);
  const today = parseDate(todayWib(now));
  if (day < today) throw new SchedulingError("Tanggal sudah lewat. Pilih hari lain.");
  if (day > today + BOOKING_WINDOW_DAYS * DAY_MS) {
    throw new SchedulingError(`Booking maksimal ${BOOKING_WINDOW_DAYS} hari ke depan.`);
  }
}

export type SlotInput = {
  date: string;
  rules: readonly ScheduleRule[];
  timeOff?: readonly TimeOff[];
  occupied?: readonly OccupiedSlot[];
};

/**
 * Susun seluruh slot untuk satu tanggal: potong jam kerja dengan durasi slot,
 * tandai yang jatuh pada jam libur atau sudah terisi.
 */
export function generateSlots(input: SlotInput): Slot[] {
  const { date, rules, timeOff = [], occupied = [] } = input;
  const weekday = weekdayOfDate(date);
  const slots: Slot[] = [];

  for (const rule of rules) {
    if (!rule.active || rule.weekday !== weekday) continue;
    if (!Number.isInteger(rule.slot_minutes) || rule.slot_minutes <= 0 || rule.slot_minutes > 720) {
      throw new SchedulingError("Durasi slot pada jadwal tidak valid.");
    }

    const from = parseClock(rule.start_time);
    const to = parseClock(rule.end_time);
    if (to <= from) throw new SchedulingError("Jam selesai jadwal harus setelah jam mulai.");

    const off = timeOff.filter((entry) => entry.staff_id === rule.staff_id);
    const busy = occupied.filter((entry) => entry.doctor_id === rule.staff_id);

    for (let start = from; start + rule.slot_minutes <= to; start += rule.slot_minutes) {
      const begin = isoAt(date, start);
      const end = isoAt(date, start + rule.slot_minutes);
      const beginMs = instant(begin, "Waktu slot");
      const endMs = instant(end, "Waktu slot");

      const blocked =
        off.some(
          (entry) =>
            instant(entry.starts_at, "Waktu mulai cuti") < endMs &&
            instant(entry.ends_at, "Waktu selesai cuti") > beginMs,
        ) ||
        busy.some(
          (entry) =>
            instant(entry.start, "Waktu slot terisi") < endMs &&
            instant(entry.end, "Waktu slot terisi") > beginMs,
        );

      slots.push({ doctor_id: rule.staff_id, start: begin, end, available: !blocked });
    }
  }

  return slots.sort(
    (a, b) => a.start.localeCompare(b.start) || a.doctor_id.localeCompare(b.doctor_id),
  );
}

export function findSlot(
  slots: readonly Slot[],
  doctorId: string,
  start: string,
): Slot | undefined {
  return slots.find((slot) => slot.doctor_id === doctorId && slot.start === start);
}

/**
 * Pertahanan lapis kedua saat booking dibuat: daftar slot dihitung ulang dari
 * database, lalu slot yang dipilih pengunjung wajib ada dan masih kosong.
 */
export function assertSlotAvailable(
  slots: readonly Slot[],
  doctorId: string,
  start: string,
): Slot {
  const slot = findSlot(slots, doctorId, start);
  if (!slot) throw new SchedulingError("Jam tersebut tidak ada pada jadwal dokter.");
  if (!slot.available) throw new SchedulingError("Jam tersebut sudah terisi. Pilih waktu lain.");
  return slot;
}

/**
 * Tenggang minimal sebelum jam praktik. Booking untuk hari ini tidak boleh
 * memilih jam yang sudah lewat atau tinggal beberapa menit lagi.
 */
export const BOOKING_LEAD_MINUTES = 30;

/** true bila slot sudah lewat atau lebih dekat dari tenggang. */
export function isSlotPast(
  start: string,
  now: Date = new Date(),
  leadMinutes: number = BOOKING_LEAD_MINUTES,
): boolean {
  return instant(start, "Waktu slot") < now.getTime() + leadMinutes * 60_000;
}

/** Tandai slot yang sudah lewat sebagai tidak tersedia (dipakai halaman publik). */
export function blockPastSlots(
  slots: readonly Slot[],
  now: Date = new Date(),
  leadMinutes: number = BOOKING_LEAD_MINUTES,
): Slot[] {
  const cutoff = now.getTime() + leadMinutes * 60_000;
  return slots.map((slot) =>
    instant(slot.start, "Waktu slot") < cutoff ? { ...slot, available: false } : slot,
  );
}

/**
 * Nomor rujukan booking dibuat di RPC `create_booking` (0033) supaya unik
 * terhadap baris yang benar-benar tersimpan. Tidak ada generator di aplikasi.
 */

// ── Skema input ──────────────────────────────────────────────────────────────
// Semua dipakai di server; UI hanya menampilkan pesan galatnya.

const personName = z
  .string()
  .trim()
  .min(2, "Nama minimal 2 karakter")
  .max(120, "Nama maksimal 120 karakter");

const phoneSchema = z
  .string()
  .trim()
  .min(1, "Nomor telepon wajib diisi")
  .transform(normalizePhone)
  .refine(isValidPhone, "Nomor telepon tidak valid. Contoh: 0812 3456 7890");

function optionalText(max: number) {
  return z
    .string()
    .trim()
    .max(max, `Maksimal ${max} karakter`)
    .transform((value) => (value === "" ? null : value));
}

function optionalUuid(message: string) {
  return z
    .string()
    .trim()
    .transform((value) => (value === "" ? null : value))
    .refine((value) => value === null || z.uuid().safeParse(value).success, message);
}

/** Input `<select>` berupa string kosong/angka → bilangan bulat terbatas. */
function intInRange(min: number, max: number, message: string) {
  return z
    .string()
    .trim()
    .transform((value) => (value === "" ? Number.NaN : Number(value)))
    .refine((value) => Number.isInteger(value) && value >= min && value <= max, message);
}

/** Baris jadwal mingguan dari form admin. */
export const scheduleRuleSchema = z
  .object({
    staff_id: z.uuid("Dokter tidak valid"),
    weekday: intInRange(0, 6, "Hari tidak valid"),
    start_time: z.string().trim().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Jam mulai harus HH:MM"),
    end_time: z.string().trim().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Jam selesai harus HH:MM"),
    slot_minutes: intInRange(5, 240, "Durasi slot harus antara 5 dan 240 menit"),
  })
  .refine((value) => value.end_time > value.start_time, {
    message: "Jam selesai harus setelah jam mulai",
    path: ["end_time"],
  });

export type ScheduleRuleInput = z.output<typeof scheduleRuleSchema>;

/** Permintaan booking dari halaman publik. */
export const bookingRequestSchema = z.object({
  doctor_id: z.uuid("Dokter tidak valid"),
  service_id: optionalUuid("Layanan tidak valid"),
  date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid"),
  time: z.string().trim().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Jam tidak valid"),
  pet_name: z
    .string()
    .trim()
    .min(2, "Nama hewan minimal 2 karakter")
    .max(80, "Nama hewan maksimal 80 karakter"),
  species: z.enum(PET_SPECIES, { message: "Spesies tidak valid" }),
  client_name: personName,
  phone: phoneSchema,
  email: emailSchema,
  complaint: optionalText(300),
});

export type BookingRequestInput = z.output<typeof bookingRequestSchema>;

// ── Bantuan tampilan & form admin ────────────────────────────────────────────

/** `datetime-local` WIB (`2026-11-24T09:00`) → ISO instant ber-offset +07:00. */
export function wibInputToIso(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    throw new SchedulingError("Waktu tidak valid.");
  }
  parseDate(value.slice(0, 10));
  return `${value}:00${WIB}`;
}

/** ISO instant → `datetime-local` WIB, untuk mengisi ulang form. */
export function isoToWibInput(value: string): string {
  const ms = Date.parse(value);
  if (Number.isNaN(ms)) throw new SchedulingError("Waktu tidak valid.");
  return new Date(ms + WIB_OFFSET_MS).toISOString().slice(0, 16);
}

/** Label jam WIB singkat, mis. `09:00`. */
export function wibClock(value: string): string {
  return isoToWibInput(value).slice(11, 16);
}

/** Label rentang jam WIB, mis. `09:00–09:30`. */
export function wibRange(start: string, end: string): string {
  return `${wibClock(start)}–${wibClock(end)}`;
}

/** Tanggal WIB dari sebuah instant, format YYYY-MM-DD. */
export function wibDate(value: string): string {
  return isoToWibInput(value).slice(0, 10);
}

/** Geser tanggal kalender sejumlah hari (boleh negatif). */
export function addDays(date: string, days: number): string {
  return new Date(parseDate(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Jam libur/izin dari form admin. */
export const timeOffSchema = z
  .object({
    staff_id: z.uuid("Dokter tidak valid"),
    start: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/, "Waktu mulai tidak valid"),
    end: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/, "Waktu selesai tidak valid"),
    reason: optionalText(200),
  })
  .refine((value) => value.end > value.start, {
    message: "Waktu selesai harus setelah waktu mulai",
    path: ["end"],
  });

export type TimeOffInput = z.output<typeof timeOffSchema>;
