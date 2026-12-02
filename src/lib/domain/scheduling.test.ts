import { describe, expect, it } from "vitest";
import {
  addDays,
  assertBookableDate,
  assertSlotAvailable,
  blockPastSlots,
  bookingRequestSchema,
  dayRange,
  findSlot,
  fitPeriodValue,
  generateSlots,
  isSlotPast,
  isoToWibInput,
  periodRange,
  scheduleRuleSchema,
  SchedulingError,
  slotIso,
  timeOffSchema,
  todayWib,
  weekdayOfDate,
  wibClock,
  wibDate,
  wibInputToIso,
  wibRange,
  WEEKDAY_LABEL,
  type ScheduleRule,
} from "./scheduling";

const VET = "33333333-3333-4333-8333-333333333333";
const OTHER_VET = "44444444-4444-4444-8444-444444444444";

/** 23 Nov 2026 = Senin. */
const MONDAY = "2026-11-23";
const TUESDAY = "2026-11-24";

const RULE: ScheduleRule = {
  id: "sched-1",
  staff_id: VET,
  weekday: 1,
  start_time: "09:00",
  end_time: "16:00",
  slot_minutes: 30,
  active: true,
};

function rules(overrides: Partial<ScheduleRule> = {}): ScheduleRule[] {
  return [{ ...RULE, ...overrides }];
}

describe("tanggal & jam", () => {
  it("menentukan hari dalam seminggu dari tanggal kalender", () => {
    expect(weekdayOfDate(MONDAY)).toBe(1);
    expect(weekdayOfDate(TUESDAY)).toBe(2);
    expect(weekdayOfDate("2026-11-22")).toBe(0);
    expect(WEEKDAY_LABEL[weekdayOfDate(MONDAY)]).toBe("Senin");
  });

  it("menolak tanggal yang bukan tanggal kalender nyata", () => {
    expect(() => weekdayOfDate("2026-02-30")).toThrow(SchedulingError);
    expect(() => weekdayOfDate("23-11-2026")).toThrow(SchedulingError);
    expect(() => weekdayOfDate("2026-13-01")).toThrow(SchedulingError);
  });

  it("menyusun rentang satu hari dalam WIB", () => {
    expect(dayRange(MONDAY)).toEqual({
      from: "2026-11-23T00:00:00+07:00",
      to: "2026-11-24T00:00:00+07:00",
    });
  });

  it("menyusun rentang bulan dan tahun dalam WIB", () => {
    expect(periodRange("day", MONDAY)).toEqual(dayRange(MONDAY));
    expect(periodRange("month", "2026-11")).toEqual({
      from: "2026-11-01T00:00:00+07:00",
      to: "2026-12-01T00:00:00+07:00",
    });
    // Desember lintas tahun.
    expect(periodRange("month", "2026-12")).toEqual({
      from: "2026-12-01T00:00:00+07:00",
      to: "2027-01-01T00:00:00+07:00",
    });
    expect(periodRange("year", "2026")).toEqual({
      from: "2026-01-01T00:00:00+07:00",
      to: "2027-01-01T00:00:00+07:00",
    });
  });

  it("menolak nilai periode yang tidak valid", () => {
    expect(() => periodRange("day", "2026-13-01")).toThrow(SchedulingError);
    expect(() => periodRange("month", "2026-13")).toThrow(SchedulingError);
    expect(() => periodRange("month", "2026-11-23")).toThrow(SchedulingError);
    expect(() => periodRange("year", "2026-11")).toThrow(SchedulingError);
    // Arithmetika tahun 0026 menghasilkan "27-01-01" — harus ditolak, bukan 500.
    expect(() => periodRange("year", "0026")).toThrow(SchedulingError);
    expect(() => periodRange("month", "0026-12")).toThrow(SchedulingError);
  });

  it("menyesuaikan nilai input saat granularitas berpindah", () => {
    expect(fitPeriodValue("month", "2026-11-23")).toBe("2026-11");
    expect(fitPeriodValue("year", "2026-11-23")).toBe("2026");
    expect(fitPeriodValue("month", "2026")).toBe("2026-01");
    expect(fitPeriodValue("day", "2026-11")).toBe("2026-11-01");
    expect(fitPeriodValue("day", "2026")).toBe("2026-01-01");
    expect(fitPeriodValue("month", "bukan-tanggal")).toBe(`${todayWib().slice(0, 7)}`);
  });

  it("menyusun ISO slot dari tanggal dan jam", () => {
    expect(slotIso(MONDAY, "09:30")).toBe("2026-11-23T09:30:00+07:00");
    expect(() => slotIso(MONDAY, "9:30")).toThrow(SchedulingError);
  });

  it("menghitung hari ini menurut jam klinik", () => {
    // 23 Nov 2026 20:00 UTC = 24 Nov 2026 03:00 WIB.
    expect(todayWib(new Date("2026-11-23T20:00:00Z"))).toBe("2026-11-24");
    expect(todayWib(new Date("2026-11-23T10:00:00Z"))).toBe("2026-11-23");
  });
});

describe("jendela booking", () => {
  const now = new Date("2026-11-23T03:00:00Z"); // 23 Nov 2026 10:00 WIB

  it("menerima hari ini dan tanggal di masa depan yang wajar", () => {
    expect(() => assertBookableDate("2026-11-23", now)).not.toThrow();
    expect(() => assertBookableDate("2027-01-22", now)).not.toThrow();
  });

  it("menolak tanggal lampau dan terlalu jauh", () => {
    expect(() => assertBookableDate("2026-11-22", now)).toThrow("sudah lewat");
    expect(() => assertBookableDate("2027-01-23", now)).toThrow("60 hari");
    expect(() => assertBookableDate("bukan-tanggal", now)).toThrow(SchedulingError);
  });
});

describe("perhitungan slot", () => {
  it("memotong jam kerja sesuai durasi slot", () => {
    const slots = generateSlots({ date: MONDAY, rules: rules() });

    expect(slots).toHaveLength(14);
    expect(slots[0]).toEqual({
      doctor_id: VET,
      start: "2026-11-23T09:00:00+07:00",
      end: "2026-11-23T09:30:00+07:00",
      available: true,
    });
    expect(slots.at(-1)?.start).toBe("2026-11-23T15:30:00+07:00");
    expect(slots.every((slot) => slot.available)).toBe(true);
  });

  it("tidak menghasilkan slot di hari tanpa jadwal atau jadwal nonaktif", () => {
    expect(generateSlots({ date: TUESDAY, rules: rules() })).toHaveLength(0);
    expect(generateSlots({ date: MONDAY, rules: rules({ active: false }) })).toHaveLength(0);
  });

  it("menggabungkan jadwal beberapa dokter", () => {
    const slots = generateSlots({
      date: MONDAY,
      rules: [...rules(), ...rules({ id: "sched-2", staff_id: OTHER_VET })],
    });
    expect(slots).toHaveLength(28);
    expect(new Set(slots.map((slot) => slot.doctor_id))).toEqual(new Set([VET, OTHER_VET]));
  });

  it("menandai slot yang jatuh pada jam libur", () => {
    const slots = generateSlots({
      date: MONDAY,
      rules: rules(),
      timeOff: [
        { staff_id: VET, starts_at: "2026-11-23T10:00:00+07:00", ends_at: "2026-11-23T11:00:00+07:00" },
      ],
    });

    const taken = slots.filter((slot) => !slot.available).map((slot) => slot.start);
    expect(taken).toEqual([
      "2026-11-23T10:00:00+07:00",
      "2026-11-23T10:30:00+07:00",
    ]);
  });

  it("menandai slot yang bertumpuk dengan kunjungan yang sudah ada", () => {
    const slots = generateSlots({
      date: MONDAY,
      rules: rules(),
      occupied: [
        // Steril 90 menit: memakan tiga slot 30 menit.
        {
          doctor_id: VET,
          start: "2026-11-23T09:00:00+07:00",
          end: "2026-11-23T10:30:00+07:00",
        },
      ],
    });

    const taken = slots.filter((slot) => !slot.available).map((slot) => slot.start);
    expect(taken).toEqual([
      "2026-11-23T09:00:00+07:00",
      "2026-11-23T09:30:00+07:00",
      "2026-11-23T10:00:00+07:00",
    ]);
  });

  it("mengabaikan jadwal dan slot dokter lain", () => {
    const slots = generateSlots({
      date: MONDAY,
      rules: rules(),
      timeOff: [
        { staff_id: OTHER_VET, starts_at: "2026-11-23T09:00:00+07:00", ends_at: "2026-11-23T17:00:00+07:00" },
      ],
      occupied: [
        { doctor_id: OTHER_VET, start: "2026-11-23T11:00:00+07:00", end: "2026-11-23T11:30:00+07:00" },
      ],
    });

    expect(slots.every((slot) => slot.available)).toBe(true);
  });

  it("menolak jadwal cacat alih-alih berputar tanpa henti", () => {
    expect(() => generateSlots({ date: MONDAY, rules: rules({ slot_minutes: 0 }) })).toThrow(
      SchedulingError,
    );
    expect(() => generateSlots({ date: MONDAY, rules: rules({ start_time: "16:00" }) })).toThrow(
      "Jam selesai",
    );
    expect(() => generateSlots({ date: MONDAY, rules: rules({ start_time: "9:00" }) })).toThrow(
      "HH:MM",
    );
  });
});

describe("validasi slot terpilih", () => {
  const slots = generateSlots({
    date: MONDAY,
    rules: rules(),
    occupied: [
      { doctor_id: VET, start: "2026-11-23T11:00:00+07:00", end: "2026-11-23T11:30:00+07:00" },
    ],
  });

  it("menerima slot yang ada dan masih kosong", () => {
    const slot = assertSlotAvailable(slots, VET, "2026-11-23T09:00:00+07:00");
    expect(slot.available).toBe(true);
  });

  it("menolak jam di luar jadwal", () => {
    expect(() => assertSlotAvailable(slots, VET, "2026-11-23T08:00:00+07:00")).toThrow(
      "tidak ada pada jadwal",
    );
    expect(() => assertSlotAvailable(slots, OTHER_VET, "2026-11-23T09:00:00+07:00")).toThrow(
      "tidak ada pada jadwal",
    );
  });

  it("menolak slot yang sudah terisi", () => {
    expect(() => assertSlotAvailable(slots, VET, "2026-11-23T11:00:00+07:00")).toThrow(
      "sudah terisi",
    );
    expect(findSlot(slots, VET, "2026-11-23T11:00:00+07:00")?.available).toBe(false);
  });
});

describe("validasi form jadwal dokter", () => {
  const valid = {
    staff_id: VET,
    weekday: "1",
    start_time: "09:00",
    end_time: "16:00",
    slot_minutes: "30",
  };

  it("menerima input form dan mengubahnya jadi angka", () => {
    const parsed = scheduleRuleSchema.parse(valid);
    expect(parsed.weekday).toBe(1);
    expect(parsed.slot_minutes).toBe(30);
  });

  it("menolak jam selesai sebelum jam mulai", () => {
    const result = scheduleRuleSchema.safeParse({ ...valid, end_time: "08:00" });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.flatten().fieldErrors.end_time).toContain(
        "Jam selesai harus setelah jam mulai",
      );
    }
  });

  it("menolak hari dan durasi slot di luar rentang", () => {
    const badDay = scheduleRuleSchema.safeParse({ ...valid, weekday: "7" });
    expect(badDay.success).toBe(false);
    if (!badDay.success) {
      expect(badDay.error.flatten().fieldErrors.weekday).toContain("Hari tidak valid");
    }

    const badSlot = scheduleRuleSchema.safeParse({ ...valid, slot_minutes: "0" });
    expect(badSlot.success).toBe(false);
    if (!badSlot.success) {
      expect(badSlot.error.flatten().fieldErrors.slot_minutes?.[0]).toMatch(/5 dan 240/);
    }

    const empty = scheduleRuleSchema.safeParse({ ...valid, slot_minutes: "" });
    expect(empty.success).toBe(false);
  });
});

describe("validasi form booking publik", () => {
  const valid = {
    doctor_id: VET,
    service_id: "",
    date: MONDAY,
    time: "10:30",
    pet_name: "Milo",
    species: "kucing",
    client_name: "Budi Santoso",
    phone: "0812 3456 7890",
    email: "budi@email.com",
    complaint: "Muntah sejak semalam",
  };

  it("menerima input lengkap dan menormalkan telepon", () => {
    const parsed = bookingRequestSchema.parse(valid);
    expect(parsed.phone).toBe("6281234567890");
    expect(parsed.service_id).toBeNull();
    expect(parsed.complaint).toBe("Muntah sejak semalam");
  });

  it("menolak telepon, spesies, dan jam yang salah", () => {
    const result = bookingRequestSchema.safeParse({
      ...valid,
      phone: "12345",
      species: "ikan",
      time: "25:00",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const errors = result.error.flatten().fieldErrors;
      expect(errors.phone?.[0]).toMatch(/tidak valid/i);
      expect(errors.species?.[0]).toBe("Spesies tidak valid");
      expect(errors.time?.[0]).toBe("Jam tidak valid");
    }
  });

  it("mewajibkan email dan menolak format salah", () => {
    const empty = bookingRequestSchema.safeParse({ ...valid, email: "" });
    expect(empty.success).toBe(false);
    if (!empty.success) {
      expect(empty.error.flatten().fieldErrors.email?.[0]).toMatch(/wajib/i);
    }

    const bad = bookingRequestSchema.safeParse({ ...valid, email: "bukan-email" });
    expect(bad.success).toBe(false);
    if (!bad.success) {
      expect(bad.error.flatten().fieldErrors.email?.[0]).toBe("Format email tidak valid");
    }
  });

  it("menolak nama hewan yang terlalu pendek dan layanan bukan uuid", () => {
    const result = bookingRequestSchema.safeParse({
      ...valid,
      pet_name: " M ",
      service_id: "bukan-uuid",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const errors = result.error.flatten().fieldErrors;
      expect(errors.pet_name).toContain("Nama hewan minimal 2 karakter");
      expect(errors.service_id).toContain("Layanan tidak valid");
    }
  });
});

describe("bantuan waktu WIB", () => {
  it("mengubah input datetime-local menjadi instant ber-offset", () => {
    expect(wibInputToIso("2026-11-24T09:30")).toBe("2026-11-24T09:30:00+07:00");
    expect(() => wibInputToIso("2026-11-24 09:30")).toThrow(SchedulingError);
    expect(() => wibInputToIso("2026-02-30T09:00")).toThrow(SchedulingError);
    expect(() => wibInputToIso("2026-11-24T24:00")).toThrow("Waktu tidak valid");
  });

  it("mengembalikan instant ke tampilan WIB", () => {
    // 02:30 UTC = 09:30 WIB pada hari yang sama.
    expect(isoToWibInput("2026-11-24T02:30:00Z")).toBe("2026-11-24T09:30");
    // 20:00 UTC = 03:00 WIB keesokan harinya.
    expect(wibDate("2026-11-24T20:00:00Z")).toBe("2026-11-25");
    expect(wibClock("2026-11-24T02:30:00Z")).toBe("09:30");
    expect(wibRange("2026-11-24T02:30:00Z", "2026-11-24T03:00:00Z")).toBe("09:30–10:00");
    expect(() => isoToWibInput("bukan-waktu")).toThrow(SchedulingError);
  });

  it("menggeser tanggal melewati batas bulan", () => {
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
    expect(() => addDays("2026-02-30", 1)).toThrow(SchedulingError);
  });
});

describe("slot yang sudah lewat", () => {
  const now = new Date("2026-11-23T10:15:00+07:00");
  const slots = generateSlots({ date: MONDAY, rules: rules() });

  it("menandai slot di dalam tenggang sebagai tidak tersedia", () => {
    const blocked = blockPastSlots(slots, now, 30).filter((slot) => !slot.available);
    expect(blocked.map((slot) => slot.start)).toEqual([
      "2026-11-23T09:00:00+07:00",
      "2026-11-23T09:30:00+07:00",
      "2026-11-23T10:00:00+07:00",
      "2026-11-23T10:30:00+07:00",
    ]);
  });

  it("membedakan slot lewat dari slot yang masih bisa dipesan", () => {
    expect(isSlotPast("2026-11-23T10:00:00+07:00", now, 30)).toBe(true);
    expect(isSlotPast("2026-11-23T11:00:00+07:00", now, 30)).toBe(false);
    expect(() => isSlotPast("bukan-waktu", now)).toThrow(SchedulingError);
  });
});

describe("validasi jam libur", () => {
  const valid = {
    staff_id: VET,
    start: "2026-11-24T09:00",
    end: "2026-11-24T12:00",
    reason: "Operasi",
  };

  it("menerima rentang yang benar dan alasan kosong", () => {
    expect(timeOffSchema.parse(valid).reason).toBe("Operasi");
    expect(timeOffSchema.parse({ ...valid, reason: "" }).reason).toBeNull();
  });

  it("menolak rentang terbalik dan waktu tidak valid", () => {
    const reversed = timeOffSchema.safeParse({ ...valid, end: "2026-11-24T08:00" });
    expect(reversed.success).toBe(false);
    if (!reversed.success) {
      expect(reversed.error.flatten().fieldErrors.end).toContain(
        "Waktu selesai harus setelah waktu mulai",
      );
    }

    const badStart = timeOffSchema.safeParse({ ...valid, start: "besok pagi" });
    expect(badStart.success).toBe(false);
    if (!badStart.success) {
      expect(badStart.error.flatten().fieldErrors.start).toContain("Waktu mulai tidak valid");
    }
  });
});
