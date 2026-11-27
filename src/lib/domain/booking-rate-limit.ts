import { createHmac } from "node:crypto";

export type BookingRateLimitInput = {
  ip: string;
  phone: string;
  secret: string;
};

/**
 * Digest HMAC untuk bucket limiter. Jendela waktu dihitung di database
 * (`date_trunc('minute', now())`) supaya tidak bisa ditentukan pemanggil.
 */
export function bookingRateLimitKeys(input: BookingRateLimitInput): {
  ipDigest: string;
  phoneDigest: string;
} {
  if (!input.secret) throw new Error("BOOKING_RATE_LIMIT_HMAC_SECRET belum dikonfigurasi.");
  const digest = (kind: string, value: string) =>
    createHmac("sha256", input.secret).update(`${kind}:${value}`).digest("hex");
  return {
    ipDigest: digest("ip", input.ip),
    phoneDigest: digest("phone", input.phone),
  };
}
