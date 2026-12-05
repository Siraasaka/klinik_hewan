"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type TourStep = {
  /** Opsional: langkah tanpa selector tampil di tengah tanpa sorotan. */
  selector?: string;
  title: string;
  body: string;
};

type Rect = { top: number; left: number; width: number; height: number };

/** Elemen pertama yang benar-benar terlihat (display:none diabaikan). */
function findVisible(selector: string): HTMLElement | null {
  for (const element of document.querySelectorAll<HTMLElement>(selector)) {
    const rect = element.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return element;
  }
  return null;
}

/** Container scroll terdekat; null berarti halaman yang discroll. */
function scrollParentOf(element: HTMLElement): HTMLElement | null {
  let parent = element.parentElement;
  while (parent) {
    const { overflowY } = window.getComputedStyle(parent);
    if (/(auto|scroll)/.test(overflowY) && parent.scrollHeight > parent.clientHeight) {
      return parent;
    }
    parent = parent.parentElement;
  }
  return null;
}

function useIsMobile(): boolean | null {
  const [mobile, setMobile] = useState<boolean | null>(null);

  useEffect(() => {
    const query = window.matchMedia("(max-width: 767px)");
    const update = () => setMobile(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  return mobile;
}

/**
 * Mesin product tour. `storageKeyPrefix` + userId membedakan tur staf dan klien
 * di browser yang sama.
 */
export function ProductTour({
  userId,
  steps,
  mobileSteps,
  storageKeyPrefix,
  autoPath,
  startEvent,
  cardClassName,
}: {
  userId: string;
  steps: readonly TourStep[];
  mobileSteps?: readonly TourStep[];
  storageKeyPrefix: string;
  autoPath: string;
  startEvent: string;
  cardClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const mobile = useIsMobile();

  const activeSteps = mobile && mobileSteps ? mobileSteps : steps;
  const safeIndex = Math.min(index, activeSteps.length - 1);
  const step = activeSteps[safeIndex];
  const key = `${storageKeyPrefix}${userId}`;

  // Tampil sekali per pengguna; tombol putar tur membuka ulang lewat event.
  useEffect(() => {
    if (mobile === null) return;
    const timer = window.setTimeout(() => {
      if (window.location.pathname === autoPath && localStorage.getItem(key) !== "1") {
        setIndex(0);
        setOpen(true);
      }
    }, 0);
    const start = () => {
      setIndex(0);
      setOpen(true);
    };
    window.addEventListener(startEvent, start);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(startEvent, start);
    };
  }, [autoPath, key, mobile, startEvent]);

  // Sorot target; bila tidak ada (mis. menu tersembunyi peran ini), kartu tampil
  // di tengah tanpa sorotan.
  useEffect(() => {
    if (!open || !step) return;
    let frame = 0;

    const measure = () => {
      const target = step.selector ? findVisible(step.selector) : null;
      if (!target) {
        setRect(null);
        return;
      }
      const box = target.getBoundingClientRect();
      setRect({ top: box.top, left: box.left, width: box.width, height: box.height });
    };

    const reveal = () => {
      const target = step.selector ? findVisible(step.selector) : null;
      if (target) {
        const box = target.getBoundingClientRect();
        const hidden = box.top < 8 || box.bottom > window.innerHeight - 8;
        if (hidden) {
          const parent = scrollParentOf(target);
          if (parent) {
            const parentBox = parent.getBoundingClientRect();
            parent.scrollTop +=
              box.top - parentBox.top - (parentBox.height - box.height) / 2;
          } else {
            target.scrollIntoView({ block: "center", inline: "nearest" });
          }
        }
      }
      // Dua frame: satu untuk scroll, satu untuk layout akhir.
      frame = window.requestAnimationFrame(() => {
        frame = window.requestAnimationFrame(measure);
      });
    };

    reveal();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open, step]);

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

  if (!open || !step) return null;

  const last = safeIndex === activeSteps.length - 1;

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

      <div
        className={cn(
          "bg-background pointer-events-auto absolute left-1/2 w-[min(22rem,calc(100vw-2rem))] -translate-x-1/2 space-y-3 rounded-xl border p-4 shadow-xl",
          cardClassName ?? "bottom-4",
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-muted-foreground text-xs">
              Langkah {safeIndex + 1} dari {activeSteps.length}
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
              disabled={safeIndex === 0}
              onClick={() => setIndex(Math.max(0, safeIndex - 1))}
            >
              <ChevronLeft className="size-3.5" />
              Kembali
            </Button>
            <Button
              type="button"
              size="sm"
              autoFocus
              onClick={() =>
                last
                  ? finish()
                  : setIndex(Math.min(safeIndex + 1, activeSteps.length - 1))
              }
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
