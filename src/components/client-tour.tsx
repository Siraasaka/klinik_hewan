"use client";

import { usePathname } from "next/navigation";
import { CircleHelp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProductTour, type TourStep } from "@/components/product-tour";

export const CLIENT_TOUR_EVENT = "klinik-tour-client:start";

const KEY_PREFIX = "klinik-tour-client-v1:";

const STEPS: readonly TourStep[] = [
  {
    selector: '[data-tour="client-next"]',
    title: "Kunjungan berikutnya",
    body: "Jadwal kontrol atau kunjungan yang sudah dipesan tampil di sini.",
  },
  {
    selector: '[data-tour="client-pets"]',
    title: "Hewan saya",
    body: "Klik kartu hewan untuk membuka kartu vaksin dan riwayatnya.",
  },
  {
    selector: '[data-tour="client-nav"]',
    title: "Navigasi portal",
    body: "Booking, Kabar, Tagihan, dan Akun ada di menu ini.",
  },
  {
    selector: '[data-tour="client-bills"]',
    title: "Tagihan terbuka",
    body: "Sisa tagihan yang belum dibayar tampil di sini.",
  },
  {
    selector: '[data-tour="client-news"]',
    title: "Kabar rawat inap",
    body: "Catatan harian hewan yang dirawat atau dititipkan.",
  },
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
      cardClassName="bottom-24 md:bottom-4"
    />
  );
}
