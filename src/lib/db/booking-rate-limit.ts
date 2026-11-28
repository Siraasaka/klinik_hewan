import { bookingRateLimitIpDigest } from "@/lib/domain/booking-rate-limit";

/**
 * Digest IP untuk bucket limiter booking. Hitungan dan penolakan terjadi di RPC
 * `create_booking`; digest nomor dihitung di sana dari nomor itu sendiri.
 */
export function bookingRateLimitDigest(ip: string): string {
  // shortcut: fallback development only; production wajib mengisi secret deploy.
  const secret =
    process.env.BOOKING_RATE_LIMIT_HMAC_SECRET ??
    (process.env.NODE_ENV === "production" ? "" : "development-only-booking-secret");
  return bookingRateLimitIpDigest({ ip, secret });
}
