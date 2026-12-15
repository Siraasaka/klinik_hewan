import { describe, expect, it } from "vitest";
import { agendaState, DEFAULT_SERVICE_COLORS, parseDateParam, serviceColors, textOn, weekStart } from "./agenda";

describe("agendaState", () => {
  it("booking, datang, selesai", () => {
    expect(agendaState("booked")).toBe("booking");
    expect(agendaState("confirmed")).toBe("booking");
    expect(agendaState("checked_in")).toBe("datang");
    expect(agendaState("treatment")).toBe("datang");
    expect(agendaState("awaiting_payment")).toBe("selesai");
    expect(agendaState("paid")).toBe("selesai");
    expect(agendaState("completed")).toBe("selesai");
  });
});

describe("serviceColors", () => {
  it("menimpa yang valid, abaikan yang kotor", () => {
    const c = serviceColors({ vaksin: "#FF0000", bedah: "merah", asing: "#000000" });
    expect(c.vaksin).toBe("#ff0000");
    expect(c.bedah).toBe(DEFAULT_SERVICE_COLORS.bedah);
    expect("asing" in c).toBe(false);
  });
  it("null = bawaan", () => expect(serviceColors(null)).toEqual(DEFAULT_SERVICE_COLORS));
});

describe("textOn", () => {
  it("putih di atas gelap, gelap di atas terang", () => {
    expect(textOn("#1a3a8a")).toBe("#ffffff");
    expect(textOn("#3f9e5a")).toBe("#ffffff");
    expect(textOn("#fff3b0")).toBe("#1f1a16");
    expect(textOn("#e3b53f")).toBe("#1f1a16");
  });
});

describe("weekStart & parseDateParam", () => {
  it("Senin dari minggu itu", () => {
    expect(weekStart("2026-12-16")).toBe("2026-12-14");
    expect(weekStart("2026-12-20")).toBe("2026-12-14");
    expect(weekStart("2026-12-14")).toBe("2026-12-14");
  });
  it("tanggal jelek pakai fallback", () => {
    expect(parseDateParam("2026-12-01", "x")).toBe("2026-12-01");
    expect(parseDateParam("kemarin", "2026-12-16")).toBe("2026-12-16");
    expect(parseDateParam(undefined, "2026-12-16")).toBe("2026-12-16");
  });
});
