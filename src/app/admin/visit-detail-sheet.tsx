"use client";

import Link from "next/link";
import { useActionState, useCallback, useEffect, useState } from "react";
import { VisitStatusBadge } from "@/components/visit-status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { FormState } from "@/lib/action";
import type { AgendaRow } from "@/lib/db/agenda";
import { PET_SPECIES_LABEL, type PetSpecies } from "@/lib/domain/patient";
import { wibClock } from "@/lib/domain/scheduling";
import { BookingSheet } from "./booking-sheet";
import { cancelBookingAction } from "./antrean/actions";
import type { BookingOptions } from "./antrean/forms";

const INITIAL: FormState = { ok: false };

const DATE = new Intl.DateTimeFormat("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-2 py-1.5">
      <dt className="text-muted-foreground text-sm">{label}</dt>
      <dd className="text-sm">{value}</dd>
    </div>
  );
}

export function VisitDetailSheet({
  open,
  onOpenChange,
  row,
  booking,
  canOpenVisit = true,
  canManage = true,
  onChanged,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  row: AgendaRow;
  booking?: BookingOptions;
  canOpenVisit?: boolean;
  canManage?: boolean;
  onChanged?: () => void;
}) {
  const [state, action, pending] = useActionState(cancelBookingAction, INITIAL);
  const [confirmFor, setConfirmFor] = useState<string | null>(null);
  const [editingFor, setEditingFor] = useState<string | null>(null);
  const confirming = confirmFor === row.id;
  const editing = editingFor === row.id;

  const schedulable = row.status === "booked" || row.status === "confirmed";
  const manageable = canManage && schedulable;
  const editable = manageable && Boolean(booking?.editVisit);

  const handleOpenChange = useCallback(
    (next: boolean) => {
      if (!next) {
        setConfirmFor(null);
        setEditingFor(null);
      }
      onOpenChange(next);
    },
    [onOpenChange],
  );

  useEffect(() => {
    if (state.ok) {
      onOpenChange(false);
      onChanged?.();
    }
  }, [state.ok, onChanged, onOpenChange]);

  return (
    <>
      <Sheet open={open} onOpenChange={handleOpenChange}>
        <SheetContent className="data-[side=right]:w-full data-[side=right]:sm:max-w-md">
          <SheetHeader className="border-b px-6 py-5">
            <SheetTitle className="text-lg font-semibold">Detail booking</SheetTitle>
            <SheetDescription>{DATE.format(new Date(row.agenda_at))}</SheetDescription>
          </SheetHeader>

          <div className="flex-1 space-y-4 overflow-y-auto px-6 pb-8">
            <dl>
              <DetailRow label="Hewan" value={row.pet_name} />
              <DetailRow
                label="Spesies"
                value={PET_SPECIES_LABEL[row.species as PetSpecies] ?? row.species}
              />
              <DetailRow label="Pemilik" value={row.client_name} />
              <DetailRow label="Layanan" value={row.service_name ?? "—"} />
              <DetailRow label="Dokter" value={row.doctor_name ?? "Belum ditentukan"} />
              <DetailRow label="Tanggal" value={DATE.format(new Date(row.agenda_at))} />
              <DetailRow label="Jam" value={`${wibClock(row.agenda_at)} WIB`} />
            </dl>

            <div className="flex flex-wrap items-center gap-2">
              <VisitStatusBadge status={row.status} />
              {row.priority && <span className="text-destructive text-xs font-semibold">Darurat</span>}
            </div>

            <div className="flex flex-wrap gap-2 border-t pt-4">
              {canOpenVisit && (
                <Button asChild>
                  <Link href={`/admin/pemeriksaan/${row.id}`}>Buka kunjungan</Link>
                </Button>
              )}
              {editable && (
                <Button type="button" variant="outline" onClick={() => setEditingFor(row.id)}>
                  Ubah jadwal
                </Button>
              )}
              {manageable && (
                <form action={action} className="space-y-2">
                  <input type="hidden" name="visit_id" value={row.id} />
                  {confirming ? (
                    <>
                      <Input name="reason" placeholder="Alasan pembatalan (opsional)" />
                      <div className="flex flex-wrap gap-2">
                        <Button type="submit" variant="destructive" disabled={pending}>
                          {pending ? "Membatalkan…" : "Ya, batalkan"}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setConfirmFor(null)}
                          disabled={pending}
                        >
                          Batal
                        </Button>
                      </div>
                    </>
                  ) : (
                    <Button
                      type="button"
                      variant="destructive"
                      onClick={() => setConfirmFor(row.id)}
                    >
                      Batalkan booking
                    </Button>
                  )}
                  {state.message && !state.ok && (
                    <p role="alert" className="text-destructive text-xs">
                      {state.message}
                    </p>
                  )}
                </form>
              )}
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {booking?.editVisit && (
        <BookingSheet
          open={editing}
          onOpenChange={(next) => setEditingFor(next ? row.id : null)}
          booking={booking}
          onSaved={() => {
            onChanged?.();
            handleOpenChange(false);
          }}
        />
      )}
    </>
  );
}
