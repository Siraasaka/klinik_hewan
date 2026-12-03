// Barrels simple-icons ini sudah tree-shake (v16 `sideEffects: false`): chunk
// klien hanya memuat 6 ikon yang dipakai di bawah, bukan 3.400+ ikon.
// Subpath `simple-icons/icons/*` v16 hanya berisi .svg mentah (bukan modul JS),
// jadi "impor per ikon" versi paket ini memang tidak ada — jangan diganti.
// shortcut: verifikasi ulang bila simple-icons naik ke v17+ atau bundler berganti.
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
