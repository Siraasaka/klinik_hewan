"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Menu, Search } from "lucide-react";
import { AppSidebar } from "@/components/app-sidebar";
import { TOUR_SIDEBAR_EVENT } from "@/components/staff-tour";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { findNavItem, type StaffRole } from "@/lib/nav";

const DATE_LABEL = new Intl.DateTimeFormat("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

/** Bar atas desktop: cari pasien (Ctrl K), tanggal, dan pintasan antrean. */
export function AdminDesktopBar() {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <header className="bg-card sticky top-0 z-30 hidden h-15 items-center gap-4 border-b px-8 md:flex">
      <form action="/admin/pasien/hewan" role="search" className="w-full max-w-md">
        <label className="bg-background focus-within:border-primary flex h-10 items-center gap-2 rounded-xl border px-3">
          <Search className="text-muted-foreground size-4 shrink-0" />
          <input
            ref={input}
            name="q"
            type="search"
            placeholder="Cari hewan, klien, atau nomor WhatsApp…"
            aria-label="Cari pasien"
            className="placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent text-sm outline-none"
          />
          <kbd className="text-muted-foreground bg-card hidden rounded-md border px-1.5 text-[11px] lg:block">Ctrl K</kbd>
        </label>
      </form>
      <span className="text-muted-foreground ml-auto hidden text-sm whitespace-nowrap lg:block" suppressHydrationWarning>
        {DATE_LABEL.format(new Date())}
      </span>
      <Button asChild className="ml-auto rounded-xl lg:ml-0">
        <Link href="/admin/antrean">
          Buka antrean
          <ArrowRight className="size-4" />
        </Link>
      </Button>
    </header>
  );
}

/** Bar atas khusus HP. Di tablet/laptop menu sudah tampil di sidebar. */
export function AdminTopbar({
  role,
  name,
  demo,
  counts,
}: {
  role: StaffRole;
  name: string;
  demo: boolean;
  counts: Record<string, number>;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [tourActive, setTourActive] = useState(false);
  const title = findNavItem(pathname)?.label ?? "Beranda";

  useEffect(() => {
    const onTour = (event: Event) => {
      const detail = (event as CustomEvent<{ open?: boolean }>).detail;
      if (typeof detail?.open !== "boolean") return;
      setTourActive(detail.open);
      setOpen(detail.open);
    };
    window.addEventListener(TOUR_SIDEBAR_EVENT, onTour);
    return () => window.removeEventListener(TOUR_SIDEBAR_EVENT, onTour);
  }, []);

  return (
    <header className="bg-background/90 sticky top-0 z-30 flex h-14 items-center gap-2 border-b px-2 backdrop-blur-sm md:hidden">
      <Sheet open={open} onOpenChange={setOpen} modal={!tourActive}>
        <SheetTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="size-11"
            aria-label="Buka menu"
            data-tour="menu"
          >
            <Menu className="size-5" />
          </Button>
        </SheetTrigger>
        <SheetContent
          side="left"
          className="w-72 border-0 p-0"
          onInteractOutside={(event) => {
            if (tourActive) event.preventDefault();
          }}
          onFocusOutside={(event) => {
            if (tourActive) event.preventDefault();
          }}
          onEscapeKeyDown={(event) => {
            if (tourActive) event.preventDefault();
          }}
          onOpenAutoFocus={(event) => {
            if (tourActive) event.preventDefault();
          }}
        >
          <SheetTitle className="sr-only">Menu navigasi</SheetTitle>
          <AppSidebar
            role={role}
            name={name}
            demo={demo}
            counts={counts}
            onNavigate={() => setOpen(false)}
          />
        </SheetContent>
      </Sheet>
      <p className="font-heading text-base font-semibold">{title}</p>
    </header>
  );
}
