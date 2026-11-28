import { describe, expect, it } from "vitest";
import { bookingRateLimitIpDigest } from "./booking-rate-limit";

describe("bookingRateLimitIpDigest", () => {
  it("menghasilkan digest stabil tanpa menyimpan IP mentah", () => {
    const digest = bookingRateLimitIpDigest({ ip: "203.0.113.10", secret: "test-secret" });

    expect(digest).toMatch(/^[a-f0-9]{64}$/);
    expect(digest).not.toContain("203.0.113.10");
  });

  it("menolak secret kosong", () => {
    expect(() => bookingRateLimitIpDigest({ ip: "1", secret: "" })).toThrow();
  });
});
