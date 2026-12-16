"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { FormState } from "@/lib/action";
import { addDays, todayWib } from "@/lib/domain/scheduling";
import { createFollowUpAction } from "./actions";

export type FollowUpOptions = {
  pets: { id: string; name: string }[];
  services: { id: string; name: string }[];
  doctors: { id: string; full_name: string }[];
  defaults: { petId: string; serviceId: string | null; doctorId: string | null };
};

const REASONS = ["Vaksin tahunan", "Vaksin kedua", "Kontrol", "Home visit", "Nebu"];

const input = "mt-1 h-11 w-full rounded-xl border bg-transparent px-3";

/** Sheet booking lanjutan: hewan, layanan, dokter, tanggal-jam, alasan, catatan. */
export function FollowUpSheet({
  visitId,
  options,
  open,
  onOpenChange,
}: {
  visitId: string;
  options: FollowUpOptions;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [state, setState] = useState<FormState>({ ok: false });
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  const err = (k: string) => state.errors?.[k]?.[0] && <span className="text-destructive text-xs">{state.errors[k][0]}</span>;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Booking lanjutan</SheetTitle>
        </SheetHeader>
        <form
          className="space-y-4 px-4 pb-6"
          action={(fd) =>
            start(async () => {
              const res = await createFollowUpAction(visitId, fd);
              setState(res);
              if (res.ok) onOpenChange(false);
            })
          }
        >
          <label className="block text-sm font-medium">
            Hewan
            <select name="pet_id" defaultValue={options.defaults.petId} className={input}>
              {options.pets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            {err("pet_id")}
          </label>
          <label className="block text-sm font-medium">
            Layanan
            <select name="service_id" defaultValue={options.defaults.serviceId ?? ""} className={input}>
              <option value="" disabled>
                Pilih layanan
              </option>
              {options.services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            {err("service_id")}
          </label>
          <label className="block text-sm font-medium">
            Dokter
            <select name="doctor_id" defaultValue={options.defaults.doctorId ?? ""} className={input}>
              <option value="">Siapa saja</option>
              {options.doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.full_name}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm font-medium">
              Tanggal
              <input type="date" name="date" min={todayWib()} defaultValue={addDays(todayWib(), 7)} className={input} />
              {err("date")}
            </label>
            <label className="block text-sm font-medium">
              Jam
              <input type="time" name="time" defaultValue="09:00" className={input} />
              {err("time")}
            </label>
          </div>
          <div className="text-sm font-medium">
            Alasan kunjungan
            <div className="mt-2 flex flex-wrap gap-1.5">
              {REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setReason(r)}
                  className={reason === r ? "bg-foreground text-background rounded-full px-3 py-1 text-[13px]" : "bg-muted rounded-full px-3 py-1 text-[13px]"}
                >
                  {r}
                </button>
              ))}
            </div>
            <input name="reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Atau ketik sendiri" className={input} />
            {err("reason")}
          </div>
          <label className="block text-sm font-medium">
            Catatan
            <textarea name="notes" rows={2} maxLength={500} placeholder="Mis. kucing galak, minta home visit" className="mt-1 w-full rounded-xl border bg-transparent px-3 py-2" />
          </label>
          {state.message && !state.ok && <p className="text-destructive text-sm">{state.message}</p>}
          <Button disabled={pending} className="h-11 w-full rounded-xl">
            Simpan booking
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
