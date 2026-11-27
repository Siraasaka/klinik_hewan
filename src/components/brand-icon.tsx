import { siFacebook, siInstagram, siTiktok, siWhatsapp, siX, siYoutube } from "simple-icons";
import type { SocialPlatform } from "@/lib/clinic-info";

const ICONS = {
  instagram: siInstagram,
  tiktok: siTiktok,
  facebook: siFacebook,
  youtube: siYoutube,
  x: siX,
  whatsapp: siWhatsapp,
} as const;

/** Logo merek dari simple-icons, mengikuti warna teks (currentColor). */
export function BrandIcon({
  name,
  className,
}: {
  name: SocialPlatform | "whatsapp";
  className?: string;
}) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" className={className}>
      <path d={ICONS[name].path} />
    </svg>
  );
}
