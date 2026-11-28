import { describe, expect, it, vi } from "vitest";

const { insert, from } = vi.hoisted(() => {
  const insert = vi.fn(() => Promise.resolve({ error: null }));
  return { insert, from: vi.fn(() => ({ insert })) };
});

vi.mock("@/lib/supabase/server", () => ({
  getSupabaseServerClient: async () => ({ from }),
}));

vi.mock("next/headers", () => ({
  headers: async () =>
    new Headers({
      "x-forwarded-for": "10.0.0.1, 203.0.113.9",
      "user-agent": "vitest",
    }),
}));

import { auditRequestMeta, writeAudit } from "./audit";

describe("auditRequestMeta", () => {
  it("memakai entri terakhir x-forwarded-for, bukan yang diketik klien", () => {
    expect(
      auditRequestMeta({
        realIp: null,
        forwardedFor: "1.2.3.4, 203.0.113.9",
        userAgent: "ua",
      }),
    ).toEqual({ ip: "203.0.113.9", userAgent: "ua" });
  });

  it("x-real-ip menang dan nilai kosong menjadi null", () => {
    expect(
      auditRequestMeta({ realIp: "198.51.100.7", forwardedFor: null, userAgent: null }),
    ).toEqual({ ip: "198.51.100.7", userAgent: null });
    expect(
      auditRequestMeta({ realIp: "", forwardedFor: "", userAgent: "" }),
    ).toEqual({ ip: null, userAgent: null });
  });

  it("mengabaikan nilai yang bukan alamat IP", () => {
    expect(
      auditRequestMeta({ realIp: "bukan-ip", forwardedFor: null, userAgent: "ua" }),
    ).toEqual({ ip: null, userAgent: "ua" });
  });
});

describe("writeAudit", () => {
  it("menyimpan ip dan user agent dari header request", async () => {
    await writeAudit({
      actorId: "00000000-0000-0000-0000-000000000001",
      actorRole: "vet",
      action: "test.action",
      entityType: "tests",
    });

    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({ ip: "203.0.113.9", user_agent: "vitest" }),
    );
  });
});
