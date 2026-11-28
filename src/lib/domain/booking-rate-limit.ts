import { createHmac } from "node:crypto";

/**
 * Digest IP untuk bucket limiter booking. Digest nomor telepon tidak lagi
 * dihitung di sini: database menghitungnya dari `p_phone` (migrasi 0040) agar
 * tidak bisa dipalsukan pemanggil RPC.
 */
export function bookingRateLimitIpDigest(input: { ip: string; secret: string }): string {
  if (!input.secret) throw new Error("BOOKING_RATE_LIMIT_HMAC_SECRET belum dikonfigurasi.");
  return createHmac("sha256", input.secret).update(`ip:${input.ip}`).digest("hex");
}
