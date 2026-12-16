"use client";

import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

// Form tambah/ubah yang muncul dari kanan. Dipakai ulang di semua modul admin.
export function FormSheet({
  label,
  title,
  description,
  icon,
  iconOnlyOnMobile = false,
  variant = "default",
  size = "default",
  open,
  onOpenChange,
  defaultOpen,
  children,
}: {
  label: string;
  title?: string;
  description?: string;
  /** Elemen ikon (bukan komponen) supaya bisa dikirim dari server component. */
  icon?: React.ReactNode;
  /** Di layar sempit tombol tampil ikon saja; label tetap tampil mulai `sm`. */
  iconOnlyOnMobile?: boolean;
  variant?: "default" | "outline" | "ghost";
  size?: "default" | "sm";
  /** Opsional: kendalikan buka/tutup dari luar (mis. tutup setelah simpan). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Buka sheet saat pertama render (mis. tiba dari tombol pindah kunjungan). */
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange} defaultOpen={defaultOpen}>
      <SheetTrigger asChild>
        <Button
          variant={variant}
          size={size}
          className={iconOnlyOnMobile ? "max-sm:min-h-11 max-sm:min-w-11" : undefined}
          aria-label={iconOnlyOnMobile ? label : undefined}
          title={iconOnlyOnMobile ? label : undefined}
        >
          {icon ?? <Plus className="size-4" />}
          <span className={iconOnlyOnMobile ? "hidden sm:inline" : undefined}>{label}</span>
        </Button>
      </SheetTrigger>
      <SheetContent className="data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
        <SheetHeader className="border-b px-6 py-5">
          <SheetTitle className="text-lg font-semibold">{title ?? label}</SheetTitle>
          {description && <SheetDescription>{description}</SheetDescription>}
        </SheetHeader>
        {/* Form modul yang punya bingkai sendiri dibuat polos di dalam sheet. */}
        <div className="flex-1 space-y-6 overflow-y-auto px-6 pb-8 [&_form.rounded-xl]:border-0 [&_form.rounded-xl]:bg-transparent [&_form.rounded-xl]:p-0">
          {children}
        </div>
      </SheetContent>
    </Sheet>
  );
}
