import { describe, expect, it } from "vitest";
import {
  boardingNoteSchema,
  boardingStaySchema,
  dischargeStaySchema,
  isValidWibDate,
  kennelSchema,
  wibDateToIso,
} from "./boarding";

const stay = {
  pet_id: "11111111-1111-4111-8111-111111111111",
  visit_id: "33333333-3333-4333-8333-333333333333",
  kennel_id: "22222222-2222-4222-8222-222222222222",
  kind: "inap",
  admitted_on: "2026-11-26",
  daily_rate: "150000",
};

describe("boarding stay schema", () => {
  it("mengubah tanggal WIB menjadi instant dan tarif menjadi angka", () => {
    const parsed = boardingStaySchema.parse({ ...stay, notes: "  perlu infus  " });
    expect(parsed).toMatchObject({
      pet_id: stay.pet_id,
      visit_id: stay.visit_id,
      kennel_id: stay.kennel_id,
      kind: "inap",
      admitted_on: "2026-11-26T00:00:00+07:00",
      daily_rate: 150000,
      notes: "perlu infus",
    });
    expect(typeof parsed.daily_rate).toBe("number");
  });

  it("menolak jenis, id, dan tarif yang tidak valid", () => {
    expect(boardingStaySchema.safeParse({ ...stay, kind: "grooming" }).success).toBe(false);
    expect(boardingStaySchema.safeParse({ ...stay, pet_id: "bukan-uuid" }).success).toBe(false);
    expect(boardingStaySchema.safeParse({ ...stay, daily_rate: "-1" }).success).toBe(false);
    expect(boardingStaySchema.safeParse({ ...stay, daily_rate: "1.5" }).success).toBe(false);
    expect(boardingStaySchema.safeParse({ ...stay, notes: "x".repeat(1001) }).success).toBe(false);
  });

  it("menolak tanggal kosong dan tanggal kalender yang tidak ada", () => {
    expect(boardingStaySchema.safeParse({ ...stay, admitted_on: "" }).success).toBe(false);
    expect(boardingStaySchema.safeParse({ ...stay, admitted_on: "26-11-2026" }).success).toBe(false);
    expect(boardingStaySchema.safeParse({ ...stay, admitted_on: "2026-02-31" }).success).toBe(false);
  });
});

describe("boarding daily note schema", () => {
  it("menerima catatan klinis dan memakai kind default", () => {
    const parsed = boardingNoteSchema.parse({
      stay_id: "33333333-3333-4333-8333-333333333333",
      body: "  nafsu makan baik  ",
    });
    expect(parsed).toMatchObject({ kind: "note", body: "nafsu makan baik" });
  });

  it("menolak catatan kosong, kind asing, dan teks kepanjangan", () => {
    const base = { stay_id: "33333333-3333-4333-8333-333333333333", body: "sehat" };
    expect(boardingNoteSchema.safeParse({ ...base, body: "   " }).success).toBe(false);
    expect(boardingNoteSchema.safeParse({ ...base, kind: "foto" }).success).toBe(false);
    expect(boardingNoteSchema.safeParse({ ...base, body: "x".repeat(2001) }).success).toBe(false);
  });
});

describe("discharge schema", () => {
  it("mengubah tanggal pulang menjadi instant", () => {
    const parsed = dischargeStaySchema.parse({
      stay_id: "33333333-3333-4333-8333-333333333333",
      discharged_on: "2026-11-28",
    });
    expect(parsed.discharged_on).toBe("2026-11-28T00:00:00+07:00");
  });

  it("menolak tanggal pulang yang tidak valid", () => {
    expect(
      dischargeStaySchema.safeParse({
        stay_id: "33333333-3333-4333-8333-333333333333",
        discharged_on: "2026-13-01",
      }).success,
    ).toBe(false);
  });
});

describe("wibDateToIso", () => {
  it("memvalidasi tanggal nyata", () => {
    expect(isValidWibDate("2026-11-26")).toBe(true);
    expect(isValidWibDate("2026-02-31")).toBe(false);
    expect(isValidWibDate("")).toBe(false);
    expect(() => wibDateToIso("2026-11-26")).not.toThrow();
    expect(() => wibDateToIso("2026-02-31")).toThrow("Tanggal tidak valid.");
  });
});

describe("kennel schema", () => {
  const kennel = {
    code: " K01 ",
    kind: "isolasi",
    size_label: "2 x 2 m",
    daily_rate: "150000",
    capacity: "1",
    active: true,
  };

  it("menormalkan kode, ukuran kosong, dan tarif", () => {
    const parsed = kennelSchema.parse(kennel);
    expect(parsed).toMatchObject({
      code: "K01",
      kind: "isolasi",
      size_label: "2 x 2 m",
      daily_rate: 150000,
      capacity: 1,
      active: true,
    });
    expect(kennelSchema.parse({ ...kennel, size_label: "  " }).size_label).toBeNull();
  });

  it("menolak jenis, tarif, dan kapasitas yang tidak valid", () => {
    expect(kennelSchema.safeParse({ ...kennel, kind: "gudang" }).success).toBe(false);
    expect(kennelSchema.safeParse({ ...kennel, code: "" }).success).toBe(false);
    expect(kennelSchema.safeParse({ ...kennel, daily_rate: "-1" }).success).toBe(false);
    expect(kennelSchema.safeParse({ ...kennel, daily_rate: "1.5" }).success).toBe(false);
    expect(kennelSchema.safeParse({ ...kennel, capacity: "0" }).success).toBe(false);
    expect(kennelSchema.safeParse({ ...kennel, size_label: "x".repeat(41) }).success).toBe(false);
  });
});
