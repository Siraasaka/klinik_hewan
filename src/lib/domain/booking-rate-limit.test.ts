import { describe, expect, it } from "vitest";
import { bookingRateLimitKeys } from "./booking-rate-limit";

describe("bookingRateLimitKeys", () => {
  it("menghasilkan digest stabil tanpa menyimpan nilai mentah", () => {
    const result = bookingRateLimitKeys({
      ip: "203.0.113.10",
      phone: "6281234567890",
      secret: "test-secret",
    });

    expect(result.ipDigest).toMatch(/^[a-f0-9]{64}$/);
    expect(result.phoneDigest).toMatch(/^[a-f0-9]{64}$/);
    expect(result.ipDigest).not.toContain("203.0.113.10");
  });

  it("menolak secret kosong", () => {
    expect(() => bookingRateLimitKeys({ ip: "1", phone: "2", secret: "" })).toThrow();
  });
});
