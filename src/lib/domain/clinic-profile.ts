import { z } from "zod";
import { isValidPhone, normalizePhone } from "@/lib/domain/patient";

export type OpeningHour =
  | { day: number; open: string; close: string; closed?: false }
  | { day: number; closed: true };

export type SocialRow = { label: string; url: string };

export type ClinicProfile = {
  name: string;
  tagline: string;
  address: string;
  maps_url: string;
  phone: string;
  whatsapp: string;
  email: string;
  receipt_footer: string;
  opening_hours: OpeningHour[];
  socials: SocialRow[];
  logo_url: string | null;
  landing_photo_url: string | null;
  favicon_url: string | null;
  app_icon_url: string | null;
};

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Jam tidak valid");
const httpsUrl = z.string().trim().refine((v) => v === "" || /^https:\/\/\S+$/.test(v), "Link harus diawali https://");
const imageUrl = z
  .string()
  .nullable()
  .refine((v) => v === null || /^(https:\/\/|\/)\S+$/.test(v), "URL gambar tidak valid");

export const clinicProfileSchema = z.object({
  name: z.string().trim().min(1, "Nama klinik wajib diisi").max(120),
  tagline: z.string().trim().max(160),
  address: z.string().trim().max(300),
  maps_url: httpsUrl,
  phone: z.string().trim().max(30),
  whatsapp: z
    .string()
    .trim()
    .transform((v) => (v === "" ? "" : normalizePhone(v)))
    .refine((v) => v === "" || isValidPhone(v), "Nomor WhatsApp tidak valid"),
  email: z.string().trim().refine((v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Email tidak valid"),
  receipt_footer: z.string().trim().max(300),
  opening_hours: z
    .array(
      z.union([
        z.object({ day: z.number().int().min(0).max(6), closed: z.literal(true) }),
        z
          .object({ day: z.number().int().min(0).max(6), open: time, close: time, closed: z.literal(false).optional() })
          .refine((h) => h.open < h.close, "Jam tutup harus setelah jam buka"),
      ]),
    )
    .max(7),
  socials: z
    .array(z.object({ label: z.string().trim().min(1, "Nama platform wajib diisi").max(30), url: httpsUrl }))
    .max(10),
  logo_url: imageUrl,
  landing_photo_url: imageUrl,
  favicon_url: imageUrl,
  app_icon_url: imageUrl,
});

export type ClinicProfileStatus = {
  complete: boolean;
  missing: string[];
};

/** Info minimum yang dipakai landing, struk, dan pesan WA. */
export function clinicProfileStatus(profile: ClinicProfile): ClinicProfileStatus {
  const missing: string[] = [];
  if (!profile.name.trim()) missing.push("nama klinik");
  if (!profile.address.trim()) missing.push("alamat");
  if (!profile.phone.trim() && !profile.whatsapp.trim()) missing.push("kontak");
  const openDays = profile.opening_hours.filter(
    (hour) => !("closed" in hour && hour.closed),
  );
  if (openDays.length === 0) missing.push("jam buka");

  return { complete: missing.length === 0, missing };
}

/** Tanda tangan berkas gambar yang diterima (bukan percaya MIME dari browser). */
export function sniffImage(bytes: Uint8Array): "png" | "jpg" | "webp" | null {
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  const riff = String.fromCharCode(...bytes.slice(0, 4));
  const webp = String.fromCharCode(...bytes.slice(8, 12));
  return riff === "RIFF" && webp === "WEBP" ? "webp" : null;
}
