"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

/** Dipicu tombol "Putar tur" di sidebar. */
export const TOUR_EVENT = "klinik-tour:start";

const KEY_PREFIX = "klinik-tour-v1:";

type Step = { selector: string; title: string; body: string };

const STEPS: readonly Step[] = [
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

type Rect = { top: number; left: number; width: number; height: number };

export function StaffTour({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);

  const key = `${KEY_PREFIX}${userId}`;

  // Tampil sekali per pengguna; tombol sidebar membuka ulang lewat event.
  useEffect(() => {
    // Muncul otomatis hanya di beranda; modul lain bisa dibuka lewat tombol
    // "Putar tur". Ditunda satu tick supaya sidebar selesai dirender.
    const timer = window.setTimeout(() => {
      if (window.location.pathname === "/admin" && localStorage.getItem(key) !== "1") {
        setOpen(true);
      }
    }, 0);
    const start = () => {
      setIndex(0);
      setOpen(true);
    };
    window.addEventListener(TOUR_EVENT, start);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(TOUR_EVENT, start);
    };
  }, [key]);

  // Sorot target; bila tidak ada (mis. grup menu tidak terlihat peran ini),
  // kartu tetap tampil di tengah tanpa sorotan.
  useEffect(() => {
    if (!open) return;
    const measure = () => {
      const target = document.querySelector(STEPS[index].selector);
      if (!target) return setRect(null);
      const box = target.getBoundingClientRect();
      setRect({ top: box.top, left: box.left, width: box.width, height: box.height });
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open, index]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      localStorage.setItem(key, "1");
      setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, key]);

  function finish() {
    localStorage.setItem(key, "1");
    setOpen(false);
  }

  if (!open) return null;

  const step = STEPS[index];
  const last = index === STEPS.length - 1;

  return (
    <div
      role="region"
      aria-label="Tur aplikasi"
      className="pointer-events-none fixed inset-0 z-[60]"
    >
      {rect ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute rounded-lg ring-2 ring-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.55)] transition-all duration-200 motion-reduce:transition-none"
          style={{
            top: rect.top - 4,
            left: rect.left - 4,
            width: rect.width + 8,
            height: rect.height + 8,
          }}
        />
      ) : (
        <div aria-hidden="true" className="absolute inset-0 bg-black/55" />
      )}

      <div className="bg-background pointer-events-auto absolute bottom-4 left-1/2 w-[min(22rem,calc(100vw-2rem))] -translate-x-1/2 space-y-3 rounded-xl border p-4 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-muted-foreground text-xs">
              Langkah {index + 1} dari {STEPS.length}
            </p>
            <p id="tour-title" className="font-heading mt-0.5 font-semibold">
              {step.title}
            </p>
          </div>
          <button
            type="button"
            onClick={finish}
            aria-label="Tutup tur"
            className="text-muted-foreground hover:text-foreground -mt-1 grid size-8 place-items-center rounded-md"
          >
            <X className="size-4" />
          </button>
        </div>

        <p className="text-muted-foreground text-sm">{step.body}</p>

        <div className="flex items-center justify-between gap-2 pt-1">
          <Button type="button" variant="ghost" size="sm" onClick={finish}>
            Lewati
          </Button>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={index === 0}
              onClick={() => setIndex((value) => value - 1)}
            >
              <ChevronLeft className="size-3.5" />
              Kembali
            </Button>
            <Button
              type="button"
              size="sm"
              autoFocus
              onClick={() => (last ? finish() : setIndex((value) => value + 1))}
            >
              {last ? "Selesai" : "Lanjut"}
              {!last && <ChevronRight className="size-3.5" />}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
