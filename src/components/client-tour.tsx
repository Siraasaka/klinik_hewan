"use client";

import { usePathname } from "next/navigation";
import { CircleHelp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProductTour, type TourStep } from "@/components/product-tour";

export const CLIENT_TOUR_EVENT = "klinik-tour-client:start";

const KEY_PREFIX = "klinik-tour-client-v2:";

function navStep(href: string, title: string, body: string): TourStep {
  return {
    selector: `[data-tour="client-nav:${href}"]`,
    title,
    body,
    skipIfMissing: true,
  };
}

const STEPS: readonly TourStep[] = [
  {
    selector: '[data-tour="client-next"]',
    title: "Kunjungan berikutnya",
    body: "Jadwal kontrol atau kunjungan yang sudah dipesan tampil di sini.",
    skipIfMissing: true,
  },
  {
    selector: '[data-tour="client-pets"]',
    title: "Hewan saya",
    body: "Klik kartu hewan untuk membuka kartu vaksin dan riwayatnya.",
    skipIfMissing: true,
  },
  navStep(
    "/portal/booking",
    "Booking",
    "Minta jadwal kunjungan baru atau lihat booking yang sudah ada.",
  ),
  navStep(
    "/portal/kabar",
    "Kabar",
    "Catatan harian hewan yang sedang dirawat atau dititipkan.",
  ),
  navStep(
    "/portal/tagihan",
    "Tagihan",
    "Lihat tagihan terbuka dan riwayat pembayaran.",
  ),
  navStep("/portal/akun", "Akun", "Ubah profil dan nomor kontak Anda."),
];

/** Putar ulang tur dari header portal (hanya di beranda). */
export function ClientTourButton() {
  const pathname = usePathname();
  if (pathname !== "/portal") return null;

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={() => window.dispatchEvent(new Event(CLIENT_TOUR_EVENT))}
      aria-label="Putar tur aplikasi"
      title="Putar tur aplikasi"
    >
      <CircleHelp className="size-4" />
      <span className="sr-only">Putar tur</span>
    </Button>
  );
}

export function ClientTour({ userId }: { userId: string }) {
  return (
    <ProductTour
      userId={userId}
      steps={STEPS}
      storageKeyPrefix={KEY_PREFIX}
      autoPath="/portal"
      startEvent={CLIENT_TOUR_EVENT}
    />
  );
}
