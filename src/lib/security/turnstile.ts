const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/** Action widget booking; hasil siteverify harus membawa nilai yang sama. */
export const TURNSTILE_ACTION = "booking";

type SiteverifyResponse = {
  success?: boolean;
  action?: string;
  hostname?: string;
};

/**
 * Verifikasi token Turnstile di server (siteverify).
 *
 * Gagal-tertutup bila widget sudah dipasang (`NEXT_PUBLIC_TURNSTILE_SITE_KEY`)
 * tetapi secret belum diisi. Bila Turnstile belum dikonfigurasi sama sekali,
 * booking lama tetap berjalan tanpa CAPTCHA.
 */
export async function verifyTurnstile(input: {
  token: string | null;
  hostname?: string | null;
  remoteIp?: string;
}): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    if (
      process.env.NODE_ENV === "production" &&
      process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
    ) {
      console.error("[turnstile] TURNSTILE_SECRET_KEY belum diisi");
      return false;
    }
    return true;
  }

  const { token, hostname, remoteIp } = input;
  if (!token || token.length > 2048 || !hostname) return false;

  const body = new URLSearchParams({ secret, response: token });
  if (remoteIp) body.set("remoteip", remoteIp);

  try {
    const response = await fetch(SITEVERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      console.error("[turnstile] siteverify", response.status);
      return false;
    }
    const result = (await response.json()) as SiteverifyResponse;
    return (
      result.success === true &&
      result.action === TURNSTILE_ACTION &&
      result.hostname === hostname
    );
  } catch (error) {
    console.error("[turnstile]", error);
    return false;
  }
}
