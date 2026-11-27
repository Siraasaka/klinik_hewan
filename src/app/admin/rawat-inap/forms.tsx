"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { FormState } from "@/lib/action";
import type { BoardingStay, Kennel } from "@/lib/db/boarding";
import type { OwnerPetOption } from "@/lib/db/patients";
import type { QueueRow } from "@/lib/domain/queue";
import { boardingLogKinds } from "@/lib/domain/boarding";
import { createDailyNote, createStay, dischargeStayAction } from "./actions";

const logKindLabel: Record<(typeof boardingLogKinds)[number], string> = {
  note: "Catatan",
  feeding: "Makan",
  medication: "Obat",
  vitals: "Tanda vital",
};

function Message({ state }: { state: FormState }) {
  if (!state.message) return null;
  return (
    <p role="alert" className={state.ok ? "text-sm text-primary" : "text-sm text-destructive"}>
      {state.message}
    </p>
  );
}

export function BoardingForms({
  pets,
  stays,
  kennels,
  visits,
  today,
}: {
  pets: OwnerPetOption[];
  stays: BoardingStay[];
  kennels: Kennel[];
  visits: QueueRow[];
  today: string;
}) {
  const [stayState, stayAction, stayPending] = useActionState(createStay, { ok: false } satisfies FormState);
  const [noteState, noteAction, notePending] = useActionState(createDailyNote, { ok: false } satisfies FormState);
  const activeStays = stays.filter((stay) => stay.status === "active");

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form action={stayAction} className="space-y-4 rounded-xl border bg-card p-5">
        <div>
          <h2 className="font-semibold">Tambah hunian</h2>
          <p className="text-sm text-muted-foreground">Catat hewan yang dirawat inap atau dititipkan.</p>
        </div>
        <Message state={stayState} />
        <div>
          <Label htmlFor="pet_id">Hewan</Label>
          <select
            id="pet_id"
            name="pet_id"
            required
            className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-2.5 text-sm md:h-9"
          >
            <option value="">Pilih hewan</option>
            {pets.map((pet) => (
              <option key={pet.pet_id} value={pet.pet_id}>
                {pet.pet_name} · {pet.owner_name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label htmlFor="visit_id">Kunjungan (opsional)</Label>
            <select
              id="visit_id"
              name="visit_id"
              className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-2.5 text-sm md:h-9"
            >
              <option value="">Tanpa kunjungan</option>
              {visits.map((visit) => (
                <option key={visit.id} value={visit.id}>
                  Antrean {String(visit.queue_number).padStart(2, "0")} · {visit.pet_name} · {visit.owner_name}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-muted-foreground">Jika dipilih, tarif hunian masuk otomatis ke invoice kunjungan.</p>
          </div>
          <div>
            <Label htmlFor="kennel_id">Kandang</Label>
            <select
              id="kennel_id"
              name="kennel_id"
              required
              className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-2.5 text-sm md:h-9"
            >
              <option value="">Pilih kandang</option>
              {kennels.map((kennel) => (
                <option key={kennel.id} value={kennel.id}>
                  {kennel.code} · {kennel.kind}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="stay_kind">Jenis</Label>
            <select
              id="stay_kind"
              name="kind"
              className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-2.5 text-sm md:h-9"
            >
              <option value="inap">Rawat inap</option>
              <option value="penitipan">Penitipan</option>
            </select>
          </div>
          <div>
            <Label htmlFor="admitted_on">Mulai</Label>
            <Input id="admitted_on" name="admitted_on" type="date" defaultValue={today} required />
          </div>
          <div>
            <Label htmlFor="daily_rate">Tarif harian (Rp)</Label>
            <Input id="daily_rate" name="daily_rate" type="number" min="0" step="1" defaultValue="0" required />
          </div>
        </div>
        <div>
          <Label htmlFor="notes">Catatan</Label>
          <Textarea id="notes" name="notes" rows={2} maxLength={1000} />
        </div>
        <Button type="submit" disabled={stayPending}>
          {stayPending ? "Menyimpan…" : "Catat hunian"}
        </Button>
      </form>

      <form action={noteAction} className="space-y-4 rounded-xl border bg-card p-5">
        <div>
          <h2 className="font-semibold">Catatan harian</h2>
          <p className="text-sm text-muted-foreground">Nafsu makan, obat, atau tanda vital selama dirawat.</p>
        </div>
        <Message state={noteState} />
        <div>
          <Label htmlFor="stay_id">Hunian</Label>
          <select
            id="stay_id"
            name="stay_id"
            required
            className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-2.5 text-sm md:h-9"
          >
            <option value="">Pilih hunian aktif</option>
            {activeStays.map((stay) => (
              <option key={stay.id} value={stay.id}>
                {stay.pet_name} · {stay.kennel_code ?? "tanpa kandang"}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="note_kind">Jenis catatan</Label>
          <select
            id="note_kind"
            name="kind"
            className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-2.5 text-sm md:h-9"
          >
            {boardingLogKinds.map((kind) => (
              <option key={kind} value={kind}>
                {logKindLabel[kind]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="body">Catatan</Label>
          <Textarea id="body" name="body" rows={6} required maxLength={2000} />
        </div>
        <Button type="submit" disabled={notePending}>
          {notePending ? "Menyimpan…" : "Simpan catatan"}
        </Button>
      </form>
    </div>
  );
}

export function DischargeButton({ stayId, today }: { stayId: string; today: string }) {
  const [state, action, pending] = useActionState(dischargeStayAction, { ok: false } satisfies FormState);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="stay_id" value={stayId} />
      <input type="hidden" name="discharged_on" value={today} />
      <Button type="submit" variant="outline" size="sm" disabled={pending}>
        {pending ? "Memproses…" : "Pulangkan"}
      </Button>
      <Message state={state} />
    </form>
  );
}
