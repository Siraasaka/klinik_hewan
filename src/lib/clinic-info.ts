/**
 * Info publik klinik untuk landing (lokasi, kontak, sosial media).
 *
 * Sementara masih di file ini. Nanti dipindah ke tabel pengaturan supaya bisa
 * diubah dari admin → Pengaturan, tanpa mengubah tampilan: landing cukup
 * membaca objek dengan bentuk yang sama.
 * Nilai `null` / daftar kosong = tampil sebagai "menyusul".
 */

export type SocialPlatform = "instagram" | "tiktok" | "facebook" | "youtube" | "x";

export type SocialLink = {
  platform: SocialPlatform;
  /** Nama akun tanpa @, mis. "klinikhewan". */
  handle: string;
  url: string;
};

export type ClinicInfo = {
  address: string | null;
  /** Link Google Maps, mis. https://maps.app.goo.gl/... */
  mapsUrl: string | null;
  /** Nomor WhatsApp format 62..., mis. "6281234567890". */
  whatsapp: string | null;
  socials: SocialLink[];
};

export const CLINIC_INFO: ClinicInfo = {
  // CONTOH. Ganti dengan alamat asli klinik; peta di landing ikut alamat ini.
  address: "Jl. Jenderal Sudirman No. 1, Simpang Tiga, Kec. Bukit Raya, Pekanbaru, Riau",
  mapsUrl: null,
  whatsapp: null,
  socials: [],
};

export const SOCIAL_LABEL: Record<SocialPlatform, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  facebook: "Facebook",
  youtube: "YouTube",
  x: "X",
};
