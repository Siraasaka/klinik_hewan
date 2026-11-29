"use client";

import { useActionState } from "react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { FormState } from "@/lib/action";
import type { DoctorOption } from "@/lib/db/public-booking";
import type { OwnerPetOption } from "@/lib/db/patients";
import type { ConfirmedVisitRow } from "@/lib/db/queue";
import { PET_SPECIES_LABEL, type PetSpecies } from "@/lib/domain/patient";
import type { VisitStatus } from "@/lib/domain/visit-status";
import { TRANSITION_LABEL } from "@/lib/domain/queue";
import { cn } from "@/lib/utils";
import { checkInAction, transitionVisitAction, triageAction } from "./actions";

const INITIAL: FormState = { ok: false };

function FieldError({ error }: { error?: string[] }) {
  if (!error?.length) return null;
  return (
    <p role="alert" className="text-destructive text-xs">
      {error[0]}
    </p>
  );
}

function Field({
  label,
  htmlFor,
  error,
  className,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string[];
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      <FieldError error={error} />
    </div>
  );
}

function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "h-10 w-full rounded-lg border border-input bg-card px-2.5 text-sm outline-none md:h-9",
        "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
        "aria-invalid:border-destructive dark:bg-input/30",
        className,
      )}
      {...props}
    />
  );
}

function FormAlert({ state }: { state: FormState }) {
  if (!state.message) return null;
  return (
    <p
      role="alert"
      className={cn(
        "rounded-lg border px-3 py-2 text-sm sm:col-span-2",
        state.ok
          ? "border-primary/30 bg-primary/5 text-primary"
          : "border-destructive/30 bg-destructive/10 text-destructive",
      )}
    >
      {state.message}
    </p>
  );
}

function PriorityCheck({ defaultChecked }: { defaultChecked?: boolean }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input
        type="checkbox"
        name="priority"
        value="true"
        defaultChecked={defaultChecked}
        className="size-4 accent-danger"
      />
      Tandai darurat (jalur prioritas)
    </label>
  );
}

function DoctorSelect({ doctors }: { doctors: DoctorOption[] }) {
  return (
    <NativeSelect name="doctor_id" defaultValue="">
      <option value="">Belum ditentukan</option>
      {doctors.map((doctor) => (
        <option key={doctor.id} value={doctor.id}>
          {doctor.full_name}
        </option>
      ))}
    </NativeSelect>
  );
}

/** Check-in pasien walk-in (datang langsung tanpa booking). */
export function WalkInForm({
  owners,
  doctors,
}: {
  owners: OwnerPetOption[];
  doctors: DoctorOption[];
}) {
  const [state, action, pending] = useActionState(checkInAction, INITIAL);

  if (owners.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Belum ada klien/hewan terdaftar. Tambahkan lewat menu Pasien lebih dulu.
      </p>
    );
  }

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="mode" value="walk_in" />
      <FormAlert state={state} />
      <Field label="Klien & hewan" htmlFor="walk-pet" className="sm:col-span-2">
        <NativeSelect id="walk-pet" name="pair" required defaultValue="">
          <option value="" disabled>
            Pilih hewan…
          </option>
          {owners.map((row) => (
            <option key={row.pet_id} value={`${row.client_id}|${row.pet_id}`}>
              {row.pet_name} ({PET_SPECIES_LABEL[row.species as PetSpecies] ?? row.species}) ·{" "}
              {row.client_name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Dokter" htmlFor="walk-doctor">
        <DoctorSelect doctors={doctors} />
      </Field>
      <Field label="Keluhan" htmlFor="walk-complaint">
        <Input id="walk-complaint" name="chief_complaint" placeholder="Contoh: muntah sejak pagi" />
      </Field>
      <div className="sm:col-span-2">
        <PriorityCheck />
        <p className="text-muted-foreground mt-1 text-xs">
          Darurat wajib ditandai bila keluhan berisi kejang, sesak, atau perdarahan.
        </p>
      </div>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Menyimpan…" : "Masukkan antrean"}
        </Button>
      </div>
    </form>
  );
}

/** Check-in pasien yang datang dari booking terkonfirmasi. */
export function BookingCheckInForm({ bookings }: { bookings: ConfirmedVisitRow[] }) {
  const [state, action, pending] = useActionState(checkInAction, INITIAL);

  if (bookings.length === 0) {
    return <p className="text-muted-foreground text-sm">Tidak ada booking terkonfirmasi untuk hari ini.</p>;
  }

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="mode" value="booking" />
      <FormAlert state={state} />
      <Field label="Booking terkonfirmasi" htmlFor="book-visit" className="sm:col-span-2">
        <NativeSelect id="book-visit" name="visit_id" required defaultValue="">
          <option value="" disabled>
            Pilih kunjungan…
          </option>
          {bookings.map((row) => (
            <option key={row.id} value={row.id}>
              {row.pet_name} · {row.client_name}
              {row.scheduled_at ? ` · ${row.scheduled_at.slice(11, 16)}` : ""}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Catatan keluhan (opsional)" htmlFor="book-complaint" className="sm:col-span-2">
        <Input id="book-complaint" name="chief_complaint" placeholder="Boleh dikosongkan" />
      </Field>
      <div className="sm:col-span-2">
        <PriorityCheck />
      </div>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Menyimpan…" : "Check-in"}
        </Button>
      </div>
    </form>
  );
}

/** Check-in cepat satu booking, dipakai di banner antrean. */
export function QuickCheckIn({ visitId, petName }: { visitId: string; petName: string }) {
  const [state, action, pending] = useActionState(checkInAction, INITIAL);

  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="mode" value="booking" />
      <input type="hidden" name="visit_id" value={visitId} />
      <Button
        type="submit"
        size="sm"
        variant="outline"
        disabled={pending}
        aria-label={`Check-in ${petName}`}
      >
        {pending ? "…" : "Check-in"}
      </Button>
      {state.message && !state.ok && (
        <span role="alert" className="text-destructive text-xs">
          {state.message}
        </span>
      )}
    </form>
  );
}

/** Form triase: tanda vital + prioritas, lalu pindah ke triaged. */
export function TriageForm({
  visitId,
  suggestedPriority,
}: {
  visitId: string;
  suggestedPriority?: boolean;
}) {
  const [state, action, pending] = useActionState(triageAction, INITIAL);

  return (
    <form action={action} className="grid gap-3 px-4 py-4 sm:grid-cols-3">
      <input type="hidden" name="visit_id" value={visitId} />
      <FormAlert state={state} />
      <Field label="Suhu (°C)" htmlFor={`t-${visitId}`} error={state.errors?.temperature_c}>
        <Input id={`t-${visitId}`} name="temperature_c" inputMode="decimal" placeholder="38.5" required />
      </Field>
      <Field label="Denyut (bpm)" htmlFor={`hr-${visitId}`} error={state.errors?.heart_rate}>
        <Input id={`hr-${visitId}`} name="heart_rate" inputMode="numeric" placeholder="120" required />
      </Field>
      <Field label="Napas (/menit)" htmlFor={`rr-${visitId}`} error={state.errors?.respiratory_rate}>
        <Input id={`rr-${visitId}`} name="respiratory_rate" inputMode="numeric" placeholder="30" required />
      </Field>
      <Field label="Berat (kg)" htmlFor={`w-${visitId}`} error={state.errors?.weight_kg}>
        <Input id={`w-${visitId}`} name="weight_kg" inputMode="decimal" placeholder="4.2" required />
      </Field>
      <Field label="BCS (1–9)" htmlFor={`bcs-${visitId}`} error={state.errors?.body_condition_score}>
        <Input id={`bcs-${visitId}`} name="body_condition_score" inputMode="numeric" placeholder="5" required />
      </Field>
      <Field label="CRT (detik)" htmlFor={`crt-${visitId}`} error={state.errors?.capillary_refill_time}>
        <Input id={`crt-${visitId}`} name="capillary_refill_time" inputMode="decimal" placeholder="1.5" />
      </Field>
      <Field label="Membran mukosa" htmlFor={`mm-${visitId}`}>
        <Input id={`mm-${visitId}`} name="mucous_membrane" placeholder="pink" />
      </Field>
      <Field label="Skala nyeri (0–4)" htmlFor={`p-${visitId}`} error={state.errors?.pain_score}>
        <Input id={`p-${visitId}`} name="pain_score" inputMode="numeric" placeholder="2" />
      </Field>
      <Field label="Catatan" htmlFor={`n-${visitId}`} error={state.errors?.notes}>
        <Input id={`n-${visitId}`} name="notes" placeholder="Opsional" />
      </Field>
      <div className="sm:col-span-3">
        <PriorityCheck defaultChecked={suggestedPriority} />
      </div>
      <div className="sm:col-span-3">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Menyimpan…" : "Simpan & panggil"}
        </Button>
      </div>
    </form>
  );
}

/** Tombol transisi status legal (satu form, banyak tombol). */
export function TransitionForm({
  visitId,
  transitions,
  priority,
  size = "sm",
  className,
}: {
  visitId: string;
  transitions: VisitStatus[];
  priority: boolean;
  size?: "sm" | "default";
  className?: string;
}) {
  const [state, action, pending] = useActionState(transitionVisitAction, INITIAL);

  if (transitions.length === 0) return null;

  return (
    <form
      action={action}
      className={cn("flex w-full flex-wrap items-center gap-2", className)}
    >
      <input type="hidden" name="visit_id" value={visitId} />
      {[...transitions]
        .sort((a, b) => Number(a === "cancelled") - Number(b === "cancelled"))
        .map((to, index) => (
        <Button
          key={to}
          type="submit"
          name="to"
          value={to}
          size={size}
          variant={to === "cancelled" ? "ghost" : index === 0 ? "default" : "outline"}
          className={
            to === "cancelled"
              ? "text-muted-foreground hover:text-destructive ml-auto"
              : undefined
          }
          disabled={pending}
        >
          {to === "triaged" ? "Panggil" : to === "in_exam" && priority ? "Periksa darurat" : TRANSITION_LABEL[to]}
        </Button>
      ))}
      {state.message && !state.ok && (
        <p role="alert" className="text-destructive w-full text-xs">
          {state.message}
        </p>
      )}
    </form>
  );
}