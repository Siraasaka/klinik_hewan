import { createHmac } from "node:crypto";

export function bookingRateLimitIpDigest(input: { ip: string; secret: string }): string {
  if (!input.secret) throw new Error("BOOKING_RATE_LIMIT_HMAC_SECRET belum dikonfigurasi.");
  return createHmac("sha256", input.secret).update(`ip:${input.ip}`).digest("hex");
}
