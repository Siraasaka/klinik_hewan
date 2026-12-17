"use client";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { WalkInForm, type BookingOptions } from "./antrean/forms";

export function BookingSheet({
  open,
  onOpenChange,
  booking,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  booking: BookingOptions;
  onSaved?: () => void;
}) {
  const editing = Boolean(booking.editVisit);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
        <SheetHeader className="border-b px-6 py-5">
          <SheetTitle className="text-lg font-semibold">
            {editing ? "Ubah jadwal" : "Booking baru"}
          </SheetTitle>
          <SheetDescription>
            {editing
              ? "Pilih tanggal, jam, dan dokter baru untuk booking ini."
              : "Booking yang disimpan langsung berstatus terkonfirmasi."}
          </SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto px-6 pb-8">
          <WalkInForm
            mode="booking"
            owners={booking.owners}
            doctors={booking.doctors}
            services={booking.services}
            booking={booking}
            onSuccess={() => {
              onSaved?.();
              onOpenChange(false);
            }}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}
