"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ServiceOption } from "@/lib/db/public-booking";
import { PET_SPECIES, PET_SPECIES_LABEL } from "@/lib/domain/patient";
import { cn } from "@/lib/utils";
import { createBookingAction, type BookingFormState } from "./actions";

const INITIAL: BookingFormState = { ok: false };

function FieldError({ error }: { error?: string[] }) {
  if (!error?.length) return null;
  return (
    <p role="alert" className="text-destructive text-xs">
      {error[0]}
    </p>
  );
}

export function BookingForm({
  doctorId,
  doctorName,
  date,
  time,
  services,
}: {
  doctorId: string;
  doctorName: string;
  date: string;
  time: string;
  services: ServiceOption[];
}) {
  const [state, action, pending] = useActionState(createBookingAction, INITIAL);

  if (state.ok && state.reference) {
    return (
      <div className="space-y-4">
        <div className="border-primary/30 bg-primary/5 rounded-xl border px-4 py-5">
          <p className="text-primary text-xs font-semibold tracking-widest uppercase">
            Permintaan diterima
          </p>
          <p className="font-heading mt-2 text-2xl font-semibold tabular-nums">
            {state.reference}
          </p>
          <p className="text-muted-foreground mt-2 text-sm">{state.message}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href="/booking">Booking hewan lain</Link>
          </Button>
          <Button asChild variant="ghost">
            <Link href="/">Kembali ke beranda</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="doctor_id" value={doctorId} />
      <input type="hidden" name="date" value={date} />
      <input type="hidden" name="time" value={time} />

      <div className="bg-secondary/50 rounded-lg px-3 py-2 sm:col-span-2">
        <p className="text-sm font-medium">
          {doctorName} · {time}
        </p>
        <p className="text-muted-foreground text-xs">
          Slot akan dikunci setelah permintaan terkirim.
        </p>
      </div>

      {state.message && (
        <p
          role="alert"
          className="border-destructive/30 bg-destructive/10 text-destructive rounded-lg border px-3 py-2 text-sm sm:col-span-2"
        >
          {state.message}
        </p>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="booking-pet">Nama hewan</Label>
        <Input
          id="booking-pet"
          name="pet_name"
          required
          aria-invalid={Boolean(state.errors?.pet_name?.length)}
        />
        <FieldError error={state.errors?.pet_name} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="booking-species">Spesies</Label>
        <select
          id="booking-species"
          name="species"
          defaultValue="kucing"
          aria-invalid={Boolean(state.errors?.species?.length)}
          className={cn(
            "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none",
            "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
            "aria-invalid:border-destructive dark:bg-input/30",
          )}
        >
          {PET_SPECIES.map((species) => (
            <option key={species} value={species}>
              {PET_SPECIES_LABEL[species]}
            </option>
          ))}
        </select>
        <FieldError error={state.errors?.species} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="booking-owner">Nama pemilik</Label>
        <Input
          id="booking-owner"
          name="owner_name"
          required
          autoComplete="name"
          aria-invalid={Boolean(state.errors?.owner_name?.length)}
        />
        <FieldError error={state.errors?.owner_name} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="booking-phone">Nomor WhatsApp</Label>
        <Input
          id="booking-phone"
          name="phone"
          required
          inputMode="tel"
          placeholder="0812 3456 7890"
          aria-invalid={Boolean(state.errors?.phone?.length)}
        />
        <FieldError error={state.errors?.phone} />
      </div>

      {services.length > 0 && (
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="booking-service">Layanan (opsional)</Label>
          <select
            id="booking-service"
            name="service_id"
            defaultValue=""
            className={cn(
              "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none",
              "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
              "dark:bg-input/30",
            )}
          >
            <option value="">Belum tahu — tentukan di klinik</option>
            {services.map((service) => (
              <option key={service.id} value={service.id}>
                {service.name}
              </option>
            ))}
          </select>
          <FieldError error={state.errors?.service_id} />
        </div>
      )}

      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="booking-complaint">Keluhan (opsional)</Label>
        <Textarea
          id="booking-complaint"
          name="complaint"
          rows={3}
          placeholder="Mis. muntah sejak semalam, tidak mau makan"
        />
        <FieldError error={state.errors?.complaint} />
      </div>

      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending} className="w-full sm:w-auto">
          {pending ? "Mengirim…" : "Kirim permintaan booking"}
        </Button>
        <p className="text-muted-foreground mt-2 text-xs">
          <Badge variant="outline" className="mr-1">
            Tanpa akun
          </Badge>
          Permintaan dikonfirmasi manual oleh resepsionis lewat WhatsApp.
        </p>
      </div>
    </form>
  );
}
