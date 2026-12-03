/**
 * Info publik klinik untuk landing (nama, tagline, jam buka, lokasi, kontak,
 * sosial media). Nilai berasal dari Pengaturan (`clinic_settings`); daftar di
 * bawah hanya cadangan saat DB belum diisi. `null` / daftar kosong = "menyusul".
 */

import type { ClinicProfile, OpeningHour } from "@/lib/domain/clinic-profile";

export type SocialPlatform = "instagram" | "tiktok" | "facebook" | "youtube" | "x";

export type SocialLink = {
  platform: SocialPlatform;
  /** Nama akun tanpa @, mis. "klinikhewan". */
  handle: string;
  url: string;
};

export type ClinicInfo = {
  name: string;
  tagline: string | null;
  openingHours: OpeningHour[];
  address: string | null;
  /** Link Google Maps, mis. https://maps.app.goo.gl/... */
  mapsUrl: string | null;
  /** Nomor WhatsApp format 62..., mis. "6281234567890". */
  whatsapp: string | null;
  socials: SocialLink[];
};

const DEFAULT_HOURS: OpeningHour[] = [
  { day: 1, open: "09:00", close: "16:00" },
  { day: 2, open: "09:00", close: "16:00" },
  { day: 3, open: "09:00", close: "16:00" },
  { day: 4, open: "09:00", close: "16:00" },
  { day: 5, open: "09:00", close: "16:00" },
  { day: 6, open: "09:00", close: "16:00" },
  { day: 0, closed: true },
];

export const CLINIC_INFO: ClinicInfo = {
  name: "Klinik Hewan",
  tagline: "Sehat, tenang, terpercaya.",
  openingHours: DEFAULT_HOURS,
  // CONTOH. Ganti dengan alamat asli klinik; peta di landing ikut alamat ini.
  address: "Jl. Jenderal Sudirman No. 1, Simpang Tiga, Kec. Bukit Raya, Pekanbaru, Riau",
  mapsUrl: null,
  whatsapp: null,
  socials: [],
};

const DAY_LABEL = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

function clock(value: string): string {
  return value.replace(":", ".");
}

export type OpeningLine = { label: string; value: string };

/** Gabungkan hari berurutan dengan jam sama, mis. "Senin - Sabtu · 09.00 - 16.00". */
export function openingHourLines(hours: OpeningHour[]): OpeningLine[] {
  const source = hours.length > 0 ? hours : DEFAULT_HOURS;
  const valueFor = (day: number) => {
    const entry = source.find((item) => item.day === day);
    if (!entry || entry.closed) return "Tutup";
    return `${clock(entry.open)} - ${clock(entry.close)}`;
  };

  const lines: OpeningLine[] = [];
  let startDay: number | null = null;
  let lastDay: number | null = null;
  let current = "";

  const flush = () => {
    if (startDay === null || lastDay === null) return;
    lines.push({
      label:
        startDay === lastDay
          ? DAY_LABEL[startDay]
          : `${DAY_LABEL[startDay]} - ${DAY_LABEL[lastDay]}`,
      value: current,
    });
  };

  for (const day of DAY_ORDER) {
    const value = valueFor(day);
    if (startDay !== null && value === current) {
      lastDay = day;
      continue;
    }
    flush();
    startDay = day;
    lastDay = day;
    current = value;
  }
  flush();
  return lines;
}

export const SOCIAL_LABEL: Record<SocialPlatform, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  facebook: "Facebook",
  youtube: "YouTube",
  x: "X",
};

const PLATFORMS = Object.keys(SOCIAL_LABEL) as SocialPlatform[];

/** Profil dari Pengaturan → bentuk yang dibaca landing. Null = pakai bawaan. */
export function clinicInfoFromProfile(profile: ClinicProfile | null): ClinicInfo {
  if (!profile) return CLINIC_INFO;
  return {
    name: profile.name || CLINIC_INFO.name,
    tagline: profile.tagline || null,
    openingHours: profile.opening_hours,
    address: profile.address || null,
    mapsUrl: profile.maps_url || null,
    whatsapp: profile.whatsapp || null,
    socials: profile.socials.flatMap(({ label, url }) => {
      const platform = PLATFORMS.find((p) => p === label.trim().toLowerCase());
      if (!platform || !url) return [];
      const handle = url.replace(/\/+$/, "").split("/").at(-1)?.replace(/^@/, "") ?? "";
      return [{ platform, handle, url }];
    }),
  };
}
