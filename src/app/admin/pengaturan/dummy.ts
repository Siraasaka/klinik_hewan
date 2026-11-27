/**
 * DATA CONTOH untuk UI Pengaturan (belum tersambung ke database).
 * Bentuknya mengikuti docs/SPEC/pengaturan-dan-manajemen-akun.md, jadi nanti
 * cukup diganti dengan hasil query (getClinicProfile, services, templates).
 */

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

export const DUMMY_PROFILE: ClinicProfile = {
  name: "Klinik Hewan",
  tagline: "Klinik hewan untuk si kesayangan di rumah.",
  address: "Jl. Jenderal Sudirman No. 1, Simpang Tiga, Kec. Bukit Raya, Pekanbaru, Riau",
  maps_url: "",
  phone: "0761 123456",
  whatsapp: "6281234567890",
  email: "halo@klinikhewan.id",
  receipt_footer: "Terima kasih. Semoga lekas sehat!",
  opening_hours: [
    { day: 1, open: "09:00", close: "16:00" },
    { day: 2, open: "09:00", close: "16:00" },
    { day: 3, open: "09:00", close: "16:00" },
    { day: 4, open: "09:00", close: "16:00" },
    { day: 5, open: "09:00", close: "16:00" },
    { day: 6, open: "09:00", close: "14:00" },
    { day: 0, closed: true },
  ],
  socials: [
    { label: "Instagram", url: "https://instagram.com/klinikhewan" },
    { label: "TikTok", url: "https://tiktok.com/@klinikhewan" },
  ],
  logo_url: null,
  landing_photo_url: "/hero-klinik.jpg",
  favicon_url: "/favicon.ico",
  app_icon_url: null,
};

export type ServicePrice = { price: number; valid_from: string; valid_to: string | null };

export type ServiceRow = {
  id: string;
  code: string;
  name: string;
  category: string;
  duration_minutes: number;
  active: boolean;
  description: string;
  /** Urut terbaru di atas. Baris dengan valid_to null = tarif berlaku. */
  prices: ServicePrice[];
};

export const DUMMY_SERVICES: ServiceRow[] = [
  {
    id: "s1",
    code: "periksa-umum",
    name: "Periksa umum",
    category: "Medis",
    duration_minutes: 20,
    active: true,
    description: "",
    prices: [
      { price: 75000, valid_from: "2026-07-01", valid_to: null },
      { price: 60000, valid_from: "2026-01-01", valid_to: "2026-06-30" },
    ],
  },
  {
    id: "s2",
    code: "vaksin-rabies",
    name: "Vaksin rabies",
    category: "Vaksin",
    duration_minutes: 15,
    active: true,
    description: "",
    prices: [{ price: 150000, valid_from: "2026-01-01", valid_to: null }],
  },
  {
    id: "s3",
    code: "grooming-kucing",
    name: "Grooming kucing",
    category: "Grooming",
    duration_minutes: 60,
    active: true,
    description: "",
    prices: [],
  },
  {
    id: "s4",
    code: "steril-kucing-betina",
    name: "Steril kucing betina",
    category: "Bedah",
    duration_minutes: 90,
    active: true,
    description: "",
    prices: [{ price: 650000, valid_from: "2026-01-01", valid_to: null }],
  },
  {
    id: "s5",
    code: "penitipan-harian",
    name: "Penitipan harian",
    category: "Rawat inap",
    duration_minutes: 30,
    active: false,
    description: "",
    prices: [{ price: 50000, valid_from: "2026-01-01", valid_to: null }],
  },
];

export type TemplateRow = {
  key: string;
  title: string;
  body: string;
  active: boolean;
  /** Variabel yang boleh dipakai beserta contoh nilai untuk pratinjau. */
  variables: Record<string, string>;
};

export const DUMMY_TEMPLATES: TemplateRow[] = [
  {
    key: "visit_reminder_h1",
    title: "Pengingat kunjungan (H-1)",
    body: "Halo {{owner_name}}, besok {{date}} pukul {{time}} jadwal {{pet_name}} di Klinik Hewan. Balas pesan ini kalau mau ganti jadwal.",
    active: true,
    variables: { owner_name: "Budi", pet_name: "Milo", date: "Senin, 1 Des", time: "10.00" },
  },
  {
    key: "vaccine_due",
    title: "Booster vaksin jatuh tempo",
    body: "Halo {{owner_name}}, vaksin {{vaccine_name}} untuk {{pet_name}} jatuh tempo {{due_date}}. Booking jadwal lewat link di profil kami.",
    active: true,
    variables: { owner_name: "Budi", pet_name: "Milo", vaccine_name: "Rabies", due_date: "5 Des 2026" },
  },
  {
    key: "invoice_due",
    title: "Tagihan belum lunas",
    body: "Halo {{owner_name}}, tagihan {{invoice_number}} untuk {{pet_name}} sebesar {{amount}} belum lunas.",
    active: true,
    variables: { owner_name: "Budi", pet_name: "Milo", invoice_number: "INV-20261127-0001", amount: "Rp 225.000" },
  },
  {
    key: "visit_followup",
    title: "Tindak lanjut setelah periksa",
    body: "Halo {{owner_name}}, bagaimana kabar {{pet_name}} {{days}} hari setelah periksa?",
    active: false,
    variables: { owner_name: "Budi", pet_name: "Milo", days: "3" },
  },
];
