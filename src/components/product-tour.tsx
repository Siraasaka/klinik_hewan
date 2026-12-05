"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  placeTourCard,
  type TourRect,
  type TourSize,
} from "@/lib/domain/tour-placement";
import { cn } from "@/lib/utils";

export type TourStep = {
  /** Opsional: langkah tanpa selector tampil di tengah tanpa sorotan. */
  selector?: string;
  title: string;
  body: string;
  /** Target ada di sidebar; di HP sheet menu dibuka dulu. */
  sidebar?: boolean;
  /** Lewati langkah bila target tidak dirender (mis. callout sudah selesai). */
  skipIfMissing?: boolean;
};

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

function waitForVisible(
  selector: string,
  timeout: number,
  waitForLoading = false,
): Promise<HTMLElement | null> {
  const immediate = findVisible(selector);
  if (immediate) return Promise.resolve(immediate);

  return new Promise((resolve) => {
    const started = Date.now();
    const tick = () => {
      const found = findVisible(selector);
      if (found) return resolve(found);
      if (Date.now() - started >= timeout) return resolve(null);
      // Halaman masih skeleton: tunggu konten stream selesai sebelum memutuskan
      // bahwa target memang tidak ada (mis. callout profil sudah lengkap).
      if (waitForLoading && !document.querySelector("[data-tour-loading]")) {
        return resolve(null);
      }
      window.setTimeout(tick, 40);
    };
    window.setTimeout(tick, 40);
  });
}

function nextFrames(count: number): Promise<void> {
  return new Promise((resolve) => {
    const step = () => {
      if (count <= 0) return resolve();
      count -= 1;
      window.requestAnimationFrame(step);
    };
    step();
  });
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
  storageKeyPrefix,
  autoPath,
  startEvent,
  sidebarEvent,
}: {
  userId: string;
  steps: readonly TourStep[];
  storageKeyPrefix: string;
  autoPath: string;
  startEvent: string;
  sidebarEvent?: string;
}) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<TourRect | null>(null);
  const [cardSize, setCardSize] = useState<TourSize>({ width: 352, height: 260 });
  const [viewport, setViewport] = useState<TourSize>(() =>
    typeof window === "undefined"
      ? { width: 1024, height: 768 }
      : { width: window.innerWidth, height: window.innerHeight },
  );
  const mobile = useIsMobile();
  const pathname = usePathname();
  const openedAt = useRef<string | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const safeIndex = Math.min(index, Math.max(steps.length - 1, 0));
  const step = steps[safeIndex];
  const key = `${storageKeyPrefix}${userId}`;

  const setSidebarOpen = useCallback(
    (openMenu: boolean) => {
      if (!sidebarEvent) return;
      window.dispatchEvent(
        new CustomEvent(sidebarEvent, { detail: { open: openMenu } }),
      );
    },
    [sidebarEvent],
  );

  const finish = useCallback(() => {
    localStorage.setItem(key, "1");
    setOpen(false);
    setSidebarOpen(false);
  }, [key, setSidebarOpen]);

  // Tampil sekali per pengguna; tombol putar tur membuka ulang lewat event.
  useEffect(() => {
    if (mobile === null) return;
    const timer = window.setTimeout(() => {
      if (
        pathname === autoPath &&
        localStorage.getItem(key) !== "1"
      ) {
        openedAt.current = pathname;
        setTargetRect(null);
        setIndex(0);
        setOpen(true);
      }
    }, 0);
    const start = () => {
      openedAt.current = pathname;
      setTargetRect(null);
      setIndex(0);
      setOpen(true);
    };
    window.addEventListener(startEvent, start);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(startEvent, start);
    };
  }, [autoPath, key, mobile, pathname, startEvent]);

  // Navigasi lewat link asli saat tur terbuka: tutup dan tandai sudah dilihat.
  useEffect(() => {
    if (!open || !openedAt.current) return;
    if (pathname !== openedAt.current) finish();
  }, [finish, open, pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") finish();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [finish, open]);

  // Ukur kartu; perubahan isi (langkah baru) bisa mengubah tinggi.
  useLayoutEffect(() => {
    if (!open || !step) return;
    const update = () => {
      const element = cardRef.current;
      if (!element) return;
      const box = element.getBoundingClientRect();
      if (box.width <= 0 || box.height <= 0) return;
      setCardSize((previous) =>
        previous.width === box.width && previous.height === box.height
          ? previous
          : { width: box.width, height: box.height },
      );
    };
    update();
    const observer = new ResizeObserver(update);
    if (cardRef.current) observer.observe(cardRef.current);
    return () => observer.disconnect();
  }, [open, step]);

  // Buka menu bila perlu, tunggu target, scroll, lalu ukur.
  useEffect(() => {
    if (!open || !step) return;
    let cancelled = false;
    let cleanup = () => {};

    const run = async () => {
      if (mobile === null) return;

      if (mobile) {
        setSidebarOpen(Boolean(step.sidebar));
        if (step.sidebar) await new Promise((resolve) => window.setTimeout(resolve, 220));
      }

      if (cancelled) return;
      const target = step.selector
        ? await waitForVisible(
            step.selector,
            step.sidebar ? 900 : step.skipIfMissing ? 5000 : 220,
            Boolean(step.skipIfMissing),
          )
        : null;
      if (cancelled) return;

      if (!target) {
        setTargetRect(null);
        if (step.skipIfMissing) {
          if (safeIndex >= steps.length - 1) finish();
          else setIndex(safeIndex + 1);
        }
        return;
      }

      const box = target.getBoundingClientRect();
      if (box.top < 8 || box.bottom > window.innerHeight - 8) {
        const parent = scrollParentOf(target);
        if (parent) {
          const parentBox = parent.getBoundingClientRect();
          parent.scrollTop +=
            box.top - parentBox.top - (parentBox.height - box.height) / 2;
        } else {
          target.scrollIntoView({ block: "center", inline: "nearest" });
        }
      }

      await nextFrames(2);
      if (cancelled) return;

      const update = () => {
        const current = target.getBoundingClientRect();
        setTargetRect({
          top: current.top,
          left: current.left,
          width: current.width,
          height: current.height,
        });
        setViewport({
          width: window.innerWidth,
          height: window.innerHeight,
        });
      };

      update();
      window.addEventListener("resize", update);
      window.addEventListener("scroll", update, true);
      const observer = new ResizeObserver(update);
      observer.observe(target);

      cleanup = () => {
        window.removeEventListener("resize", update);
        window.removeEventListener("scroll", update, true);
        observer.disconnect();
      };
    };

    run();
    return () => {
      cancelled = true;
      cleanup();
    };
  }, [
    finish,
    mobile,
    open,
    safeIndex,
    setSidebarOpen,
    step,
    steps.length,
  ]);

  if (!open || !step) return null;

  const position = placeTourCard({
    target: targetRect,
    card: cardSize,
    viewport,
  });
  const maxCardHeight = Math.min(viewport.height - 24, 360);
  const last = safeIndex === steps.length - 1;

  return (
    <div
      role="region"
      aria-label="Tur aplikasi"
      className="pointer-events-none fixed inset-0 z-[60]"
    >
      {targetRect ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute rounded-lg ring-2 ring-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.55)] transition-all duration-200 motion-reduce:transition-none"
          style={{
            top: targetRect.top - 4,
            left: targetRect.left - 4,
            width: targetRect.width + 8,
            height: targetRect.height + 8,
          }}
        />
      ) : (
        <div aria-hidden="true" className="absolute inset-0 bg-black/55" />
      )}

      <div
        ref={cardRef}
        data-tour-card
        style={{
          top: position.top,
          left: position.left,
          width: position.width,
          maxHeight: maxCardHeight,
        }}
        className={cn(
          "bg-background pointer-events-auto fixed z-[70] space-y-3 overflow-y-auto rounded-xl border p-4 shadow-xl",
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-muted-foreground text-xs">
              Langkah {safeIndex + 1} dari {steps.length}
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
              autoFocus={mobile === false}
              onClick={() =>
                last ? finish() : setIndex(Math.min(safeIndex + 1, steps.length - 1))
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
