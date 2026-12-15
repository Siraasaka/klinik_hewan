"use client";

import { ProductTour, type TourStep } from "@/components/product-tour";
import type { StaffRole } from "@/lib/nav";

/** Dipicu tombol "Putar tur" di sidebar. */
export const TOUR_EVENT = "klinik-tour:start";
/** Dipakai ProductTour untuk membuka/menutup sheet menu di HP. */
export const TOUR_SIDEBAR_EVENT = "klinik-tour:sidebar";

// v3: langkah per peran, kartu dinamis, sheet menu dibuka otomatis.
const KEY_PREFIX = "klinik-tour-v3:";

const TEXT: Record<string, { title: string; body: string }> = {
  "/admin": {
    title: "Beranda",
    body: "Kalender kunjungan seminggu. Warna = layanan, kotak garis = booking, tanda ! = di klinik, ceklis = selesai.",
  },
  Pasien: {
    title: "Pasien",
    body: "Data klien dan hewan. Buka submenu untuk memilih salah satunya.",
  },
  "/admin/jadwal": {
    title: "Jadwal",
    body: "Jam praktik dan libur dokter.",
  },
  "/admin/antrean": {
    title: "Antrean",
    body: "Antrean aktif dan status kunjungan pasien hari ini.",
  },
  "/admin/pemeriksaan": {
    title: "Pemeriksaan",
    body: "Pasien yang sedang ditangani. Klik Mulai, isi catatan, lalu Selesai.",
  },
  "/admin/medis": {
    title: "Rekam medis",
    body: "Riwayat medis per hewan; koreksi dibuat sebagai baris baru.",
  },
  "/admin/farmasi": {
    title: "Farmasi",
    body: "Stok obat lewat ledger, resep, dan dispense.",
  },
  "/admin/vaksinasi": {
    title: "Vaksinasi",
    body: "Jadwal vaksin dan hewan yang jatuh tempo.",
  },
  "/admin/rawat-inap": {
    title: "Rawat inap",
    body: "Pantau hewan yang dirawat inap atau dititipkan.",
  },
  "/admin/kasir": {
    title: "Kasir",
    body: "Invoice, pembayaran, dan cetak struk.",
  },
  "/admin/pengingat": {
    title: "Pengingat",
    body: "Pesan WA masuk ke outbox dan dikirim worker terpisah.",
  },
  "/admin/pengaturan": {
    title: "Pengaturan",
    body: "Profil klinik, layanan & tarif, serta template WA.",
  },
};

function navStep(key: string): TourStep {
  const text = TEXT[key] ?? { title: key, body: "" };
  return {
    selector: `[data-tour="nav:${key}"]`,
    title: text.title,
    body: text.body,
    sidebar: true,
    skipIfMissing: true,
  };
}

const CLINIC_SETUP: TourStep = {
  selector: '[data-tour="admin-clinic-setup"]',
  title: "Mulai dari informasi klinik",
  body: "Nama, alamat, kontak, dan jam buka dipakai di landing page, struk, dan pesan WA. Klik “Lengkapi sekarang”.",
  skipIfMissing: true,
};

const STEPS: Record<StaffRole, readonly TourStep[]> = {
  admin: [
    CLINIC_SETUP,
    navStep("/admin"),
    navStep("Pasien"),
    navStep("/admin/pemeriksaan"),
    navStep("/admin/rawat-inap"),
    navStep("/admin/kasir"),
    navStep("/admin/pengaturan"),
  ],
  vet: [
    navStep("/admin"),
    navStep("/admin/antrean"),
    navStep("/admin/pemeriksaan"),
    navStep("/admin/medis"),
    navStep("/admin/farmasi"),
    navStep("/admin/rawat-inap"),
  ],
  receptionist: [
    navStep("/admin"),
    navStep("/admin/jadwal"),
    navStep("/admin/antrean"),
    navStep("Pasien"),
    navStep("/admin/kasir"),
    navStep("/admin/pengingat"),
  ],
  paramedic: [
    navStep("/admin"),
    navStep("/admin/antrean"),
    navStep("/admin/pemeriksaan"),
    navStep("/admin/farmasi"),
    navStep("/admin/rawat-inap"),
    navStep("/admin/vaksinasi"),
  ],
};

export function StaffTour({ userId, role }: { userId: string; role: StaffRole }) {
  return (
    <ProductTour
      userId={userId}
      steps={STEPS[role]}
      storageKeyPrefix={KEY_PREFIX}
      autoPath="/admin"
      startEvent={TOUR_EVENT}
      sidebarEvent={TOUR_SIDEBAR_EVENT}
    />
  );
}
