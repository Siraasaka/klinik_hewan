"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { FormState } from "@/lib/action";
import type { GroomerOption, GroomingService } from "@/lib/db/grooming";
import type { OwnerPetOption } from "@/lib/db/patients";
import {
  GROOMING_STATUS_LABEL,
  nextGroomingStatuses,
  type GroomingStatus,
} from "@/lib/domain/grooming";
import { formatRupiah } from "@/lib/domain/money";
import { createGroomingBookingAction, updateGroomingStatusAction } from "./actions";

function Message({ state }: { state: FormState }) {
  if (!state.message) return null;
  return (
    <p role="alert" className={state.ok ? "text-sm text-primary" : "text-sm text-destructive"}>
      {state.message}
    </p>
  );
}

export function GroomingForm({
  pets,
  services,
  groomers,
  defaultSchedule,
  defaultPetId = "",
  defaultServiceId = "",
  visitId = "",
}: {
  pets: OwnerPetOption[];
  services: GroomingService[];
  groomers: GroomerOption[];
  defaultSchedule: string;
  defaultPetId?: string;
  defaultServiceId?: string;
  /** Kunjungan yang dipindahkan; ikut tersimpan di `grooming_bookings.visit_id`. */
  visitId?: string;
}) {
  const [state, action, pending] = useActionState(createGroomingBookingAction, {
    ok: false,
  } satisfies FormState);

  return (
    <form action={action} className="space-y-4 rounded-xl border bg-card p-5">
      {visitId && <input type="hidden" name="visit_id" value={visitId} />}
      <div>
        <h2 className="font-semibold">Jadwalkan grooming</h2>
        <p className="text-sm text-muted-foreground">
          Pilih hewan, layanan, dan groomer. Tarif mengikuti harga layanan bila dikosongkan.
        </p>
      </div>
      <Message state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="pet_id">Hewan</Label>
          <select
            id="pet_id"
            name="pet_id"
            required
            defaultValue={defaultPetId}
            className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-2.5 text-sm md:h-9"
          >
            <option value="">Pilih hewan</option>
            {pets.map((pet) => (
              <option key={pet.pet_id} value={pet.pet_id}>
                {pet.pet_name} · {pet.client_name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="service_id">Layanan</Label>
          <select
            id="service_id"
            name="service_id"
            defaultValue={defaultServiceId}
            className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-2.5 text-sm md:h-9"
          >
            <option value="">Pilih layanan</option>
            {services.map((service) => (
              <option key={service.id} value={service.id}>
                {service.name}
                {service.price !== null ? ` · ${formatRupiah(service.price)}` : ""}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="groomer_id">Groomer</Label>
          <select
            id="groomer_id"
            name="groomer_id"
            className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-2.5 text-sm md:h-9"
          >
            <option value="">Belum ditentukan</option>
            {groomers.map((groomer) => (
              <option key={groomer.id} value={groomer.id}>
                {groomer.full_name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="scheduled_at">Waktu (WIB)</Label>
          <Input
            id="scheduled_at"
            name="scheduled_at"
            type="datetime-local"
            defaultValue={defaultSchedule}
            required
          />
        </div>
        <div>
          <Label htmlFor="price">Tarif (Rp)</Label>
          <Input
            id="price"
            name="price"
            type="number"
            min="0"
            step="1"
            placeholder="Ikuti tarif layanan"
          />
        </div>
        <div>
          <Label htmlFor="notes">Catatan</Label>
          <Textarea id="notes" name="notes" rows={2} maxLength={1000} />
        </div>
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "Menyimpan…" : "Simpan jadwal"}
      </Button>
    </form>
  );
}

export function GroomingStatusForm({
  bookingId,
  status,
}: {
  bookingId: string;
  status: GroomingStatus;
}) {
  const [state, action, pending] = useActionState(updateGroomingStatusAction, {
    ok: false,
  } satisfies FormState);
  const options = nextGroomingStatuses(status);
  if (options.length === 0) return null;

  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="booking_id" value={bookingId} />
      <select
        name="status"
        aria-label={`Status ${bookingId}`}
        className="h-9 rounded-lg border bg-background px-2 text-sm"
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {GROOMING_STATUS_LABEL[option]}
          </option>
        ))}
      </select>
      <Button type="submit" variant="outline" size="sm" disabled={pending}>
        {pending ? "Memproses…" : "Ubah status"}
      </Button>
      <Message state={state} />
    </form>
  );
}
