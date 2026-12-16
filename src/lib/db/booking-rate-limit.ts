import { bookingRateLimitIpDigest } from "@/lib/domain/booking-rate-limit";

export function bookingRateLimitDigest(ip: string): string {
  const secret =
    process.env.BOOKING_RATE_LIMIT_HMAC_SECRET ??
    (process.env.NODE_ENV === "production" ? "" : "development-only-booking-secret");
  return bookingRateLimitIpDigest({ ip, secret });
}
