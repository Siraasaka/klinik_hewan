import { bookingRateLimitKeys } from "@/lib/domain/booking-rate-limit";

/**
 * Digest untuk bucket limiter booking. Hitungan dan penolakan terjadi di RPC
 * `create_booking`, sehingga anon tidak bisa memanggil limiter secara terpisah.
 */
export function bookingRateLimitDigests(ip: string, phone: string): { ip: string; phone: string } {
  // shortcut: fallback development only; production wajib mengisi secret deploy.
  const secret =
    process.env.BOOKING_RATE_LIMIT_HMAC_SECRET ??
    (process.env.NODE_ENV === "production" ? "" : "development-only-booking-secret");
  const keys = bookingRateLimitKeys({ ip, phone, secret });
  return { ip: keys.ipDigest, phone: keys.phoneDigest };
}
