"use client";

import { ProductTour, type TourStep } from "@/components/product-tour";

/** Dipicu tombol "Putar tur" di sidebar. */
export const TOUR_EVENT = "klinik-tour:start";

// v2: tur mobile diperbaiki; pengguna lama melihat versi baru sekali lagi.
const KEY_PREFIX = "klinik-tour-v2:";

const STEPS: readonly TourStep[] = [
  {
    selector: '[data-tour="beranda"]',
    title: "Beranda",
    body: "Ringkasan antrean, pendapatan, dan tindak lanjut hari ini.",
  },
  {
    selector: '[data-tour="operasional"]',
    title: "Operasional harian",
    body: "Jadwal, antrean, dan data pasien ada di menu ini.",
  },
  {
    selector: '[data-tour="klinis"]',
    title: "Modul klinis",
    body: "Pemeriksaan, rekam medis, farmasi, vaksinasi, rawat inap, dan grooming.",
  },
  {
    selector: '[data-tour="keuangan"]',
    title: "Kasir & laporan",
    body: "Catat pembayaran tagihan kunjungan; laporan pendapatan untuk admin.",
  },
  {
    selector: '[data-tour="sistem"]',
    title: "Pengaturan",
    body: "Pengingat WA, pegawai, profil klinik, dan audit log sesuai peran Anda.",
  },
];

/** Di HP sidebar ada di dalam sheet yang tertutup, jadi sorot tombol menu. */
const MOBILE_STEPS: readonly TourStep[] = [
  {
    selector: '[data-tour="menu"]',
    title: "Menu utama",
    body: "Semua modul ada di tombol ini. Buka menu untuk berpindah halaman.",
  },
  {
    title: "Isi menu",
    body: "Operasional: jadwal, antrean, pasien. Klinis: pemeriksaan, rekam medis, farmasi. Keuangan: kasir, laporan. Sistem: pengingat, pegawai, pengaturan, audit.",
  },
];

export function StaffTour({ userId }: { userId: string }) {
  return (
    <ProductTour
      userId={userId}
      steps={STEPS}
      mobileSteps={MOBILE_STEPS}
      storageKeyPrefix={KEY_PREFIX}
      autoPath="/admin"
      startEvent={TOUR_EVENT}
    />
  );
}
