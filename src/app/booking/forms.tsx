"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Turnstile } from "@/components/turnstile";
import type { ServiceOption } from "@/lib/db/public-booking";
import { PET_SPECIES, PET_SPECIES_LABEL, type PetSpecies } from "@/lib/domain/patient";
import { cn } from "@/lib/utils";
import { createBookingAction, type BookingFormState } from "./actions";

const INITIAL: BookingFormState = { ok: false };

/** Data akun klien yang sedang login, untuk mengisi form otomatis. */
export type BookingPrefill = {
  ownerName: string;
  phone: string;
  email: string;
  pets: Array<{ id: string; name: string; species: string }>;
};

function asSpecies(value: string): PetSpecies {
  return (PET_SPECIES as readonly string[]).includes(value) ? (value as PetSpecies) : "lainnya";
}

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
  prefill,
}: {
  doctorId: string;
  doctorName: string;
  date: string;
  time: string;
  services: ServiceOption[];
  prefill?: BookingPrefill;
}) {
  const [state, action, pending] = useActionState(createBookingAction, INITIAL);
  const [captchaToken, setCaptchaToken] = useState("");
  const captchaEnabled = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);
  const firstPet = prefill?.pets[0];
  const [petId, setPetId] = useState<string>(firstPet?.id ?? "lain");
  const [petName, setPetName] = useState(firstPet?.name ?? "");
  const [species, setSpecies] = useState<PetSpecies>(firstPet ? asSpecies(firstPet.species) : "kucing");

  function pickPet(id: string) {
    setPetId(id);
    const pet = prefill?.pets.find((entry) => entry.id === id);
    setPetName(pet?.name ?? "");
    if (pet) setSpecies(asSpecies(pet.species));
  }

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
            {prefill ? (
              <Link href="/portal/booking">Lihat booking saya</Link>
            ) : (
              <Link href="/">Kembali ke beranda</Link>
            )}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form action={action} className="grid gap-4" aria-label={`Booking ${doctorName} jam ${time}`}>
      <input type="hidden" name="doctor_id" value={doctorId} />
      <input type="hidden" name="date" value={date} />
      <input type="hidden" name="time" value={time} />


      {state.message && (
        <p
          role="alert"
          className="border-destructive/30 bg-destructive/10 text-destructive rounded-lg border px-3 py-2 text-sm "
        >
          {state.message}
        </p>
      )}

      {prefill && prefill.pets.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Hewan yang dibawa</legend>
          <div className="flex flex-wrap gap-2">
            {[...prefill.pets, { id: "lain", name: "Hewan lain", species: "" }].map((pet) => (
              <label
                key={pet.id}
                className={cn(
                  "flex h-10 cursor-pointer items-center rounded-full border px-4 text-sm transition-colors",
                  petId === pet.id
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-background hover:border-primary",
                )}
              >
                <input
                  type="radio"
                  name="pet_choice"
                  value={pet.id}
                  checked={petId === pet.id}
                  onChange={() => pickPet(pet.id)}
                  className="sr-only"
                />
                {pet.name}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <div className={cn("space-y-1.5", prefill?.pets.length && petId !== "lain" && "sr-only")}>
        <Label htmlFor="booking-pet">Nama hewan</Label>
        <Input
          id="booking-pet"
          name="pet_name"
          required
          value={petName}
          onChange={(event) => setPetName(event.target.value)}
          aria-invalid={Boolean(state.errors?.pet_name?.length)}
        />
        <FieldError error={state.errors?.pet_name} />
      </div>

      <div className={cn("space-y-1.5", prefill?.pets.length && petId !== "lain" && "sr-only")}>
        <Label htmlFor="booking-species">Spesies</Label>
        <select
          id="booking-species"
          name="species"
          value={species}
          onChange={(event) => setSpecies(event.target.value as PetSpecies)}
          aria-invalid={Boolean(state.errors?.species?.length)}
          className={cn(
            "h-10 w-full rounded-lg border border-input bg-card md:h-9 px-2.5 text-sm outline-none",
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
        <Label htmlFor="booking-owner">Nama klien</Label>
        <Input
          id="booking-owner"
          name="client_name"
          required
          defaultValue={prefill?.ownerName}
          autoComplete="name"
          aria-invalid={Boolean(state.errors?.client_name?.length)}
        />
        <FieldError error={state.errors?.client_name} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="booking-phone">Nomor WhatsApp</Label>
        <Input
          id="booking-phone"
          name="phone"
          required
          defaultValue={prefill?.phone}
          inputMode="tel"
          placeholder="0812 3456 7890"
          aria-invalid={Boolean(state.errors?.phone?.length)}
        />
        <FieldError error={state.errors?.phone} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="booking-email">Email</Label>
        <Input
          id="booking-email"
          name="email"
          type="email"
          required
          defaultValue={prefill?.email}
          autoComplete="email"
          placeholder="nama@email.com"
          aria-invalid={Boolean(state.errors?.email?.length)}
        />
        <FieldError error={state.errors?.email} />
      </div>

      {services.length > 0 && (
        <div className="space-y-1.5 ">
          <Label htmlFor="booking-service">Layanan (opsional)</Label>
          <select
            id="booking-service"
            name="service_id"
            defaultValue=""
            className={cn(
              "h-10 w-full rounded-lg border border-input bg-card md:h-9 px-2.5 text-sm outline-none",
              "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
              "dark:bg-input/30",
            )}
          >
            <option value="">Belum tahu, tentukan di klinik</option>
            {services.map((service) => (
              <option key={service.id} value={service.id}>
                {service.name}
              </option>
            ))}
          </select>
          <FieldError error={state.errors?.service_id} />
        </div>
      )}

      <div className="space-y-1.5 ">
        <Label htmlFor="booking-complaint">Keluhan (opsional)</Label>
        <Textarea
          id="booking-complaint"
          name="complaint"
          rows={3}
          placeholder="Mis. muntah sejak semalam, tidak mau makan"
        />
        <FieldError error={state.errors?.complaint} />
      </div>

      <Turnstile action="booking" onToken={setCaptchaToken} resetSignal={state} />

      <div className="">
        <Button
          type="submit"
          disabled={pending || (captchaEnabled && !captchaToken)}
          className="w-full sm:w-auto"
        >
          {pending ? "Mengirim…" : "Kirim permintaan booking"}
        </Button>
        <p className="text-muted-foreground mt-2 text-xs">
          <Badge variant="outline" className="mr-1">
            {prefill ? "Dari akunmu" : "Tanpa akun"}
          </Badge>
          Resepsionis mengonfirmasi lewat WhatsApp.
        </p>
      </div>
    </form>
  );
}
