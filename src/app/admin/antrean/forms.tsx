"use client";

import { useActionState, useState } from "react";
import type { ReactNode } from "react";
import { CalendarCheck, PawPrint } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { FormState } from "@/lib/action";
import type { DoctorOption } from "@/lib/db/public-booking";
import type { OwnerPetOption } from "@/lib/db/patients";
import type { ConfirmedVisitRow } from "@/lib/db/queue";
import type { VisitServiceOption } from "@/lib/db/services";
import { formatRupiah } from "@/lib/domain/money";
import {
  PET_SEX,
  PET_SEX_LABEL,
  PET_SPECIES,
  PET_SPECIES_LABEL,
  type PetSpecies,
} from "@/lib/domain/patient";
import { wibClock } from "@/lib/domain/scheduling";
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

/** Pilih layanan kunjungan; wajib agar invoice tidak pernah kosong. */
function ServiceSelect({
  id,
  services,
  defaultValue = "",
  required = true,
}: {
  id: string;
  services: VisitServiceOption[];
  defaultValue?: string;
  required?: boolean;
}) {
  return (
    <NativeSelect id={id} name="service_id" required={required} defaultValue={defaultValue}>
      <option value="" disabled>
        Pilih layanan…
      </option>
      {services.map((service) => (
        <option key={service.id} value={service.id}>
          {service.name}
          {service.price !== null ? ` · ${formatRupiah(service.price)}` : ""}
        </option>
      ))}
    </NativeSelect>
  );
}

function SummaryBox({ children }: { children: ReactNode }) {
  return (
    <div className="bg-muted/50 rounded-lg border px-3 py-2 text-sm sm:col-span-2">{children}</div>
  );
}

type CheckInMode = "walk_in" | "booking";

/** Pilihan jalur check-in di atas form, seperti preview: Walk in atau Booked. */
function ModeChoice({
  mode,
  onChange,
}: {
  mode: CheckInMode;
  onChange: (mode: CheckInMode) => void;
}) {
  const options = [
    {
      value: "walk_in" as const,
      icon: <PawPrint className="size-4" />,
      title: "Walk in",
      hint: "Datang langsung, tanpa booking",
    },
    {
      value: "booking" as const,
      icon: <CalendarCheck className="size-4" />,
      title: "Booked",
      hint: "Check-in booking terkonfirmasi hari ini",
    },
  ];

  return (
    <fieldset className="grid gap-2.5 sm:grid-cols-2">
      <legend className="sr-only">Jenis check-in</legend>
      {options.map((option) => {
        const active = mode === option.value;
        return (
          <label
            key={option.value}
            className={cn(
              "flex cursor-pointer items-start gap-2.5 rounded-xl border bg-card px-3.5 py-3 transition-colors",
              "has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
              active ? "border-primary bg-accent/60" : "hover:border-primary/45",
            )}
          >
            <input
              type="radio"
              name="checkin_mode_choice"
              value={option.value}
              checked={active}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            <span
              className={cn(
                "grid size-9 shrink-0 place-items-center rounded-lg",
                active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
              )}
            >
              {option.icon}
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{option.title}</span>
              <span className="text-muted-foreground block text-xs">{option.hint}</span>
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}

/** Satu pintu masuk antrean: pilih Walk in atau Booked, lalu isi form terkait. */
export function CheckInForm({
  owners,
  doctors,
  services,
  bookings,
}: {
  owners: OwnerPetOption[];
  doctors: DoctorOption[];
  services: VisitServiceOption[];
  bookings: ConfirmedVisitRow[];
}) {
  const [mode, setMode] = useState<CheckInMode>("walk_in");

  return (
    <div className="space-y-4">
      <ModeChoice mode={mode} onChange={setMode} />
      {mode === "walk_in" ? (
        <WalkInForm owners={owners} doctors={doctors} services={services} />
      ) : (
        <BookingCheckInForm bookings={bookings} services={services} />
      )}
    </div>
  );
}

/** Check-in pasien walk-in (datang langsung tanpa booking). */
export function WalkInForm({
  owners,
  doctors,
  services,
}: {
  owners: OwnerPetOption[];
  doctors: DoctorOption[];
  services: VisitServiceOption[];
}) {
  const [state, action, pending] = useActionState(checkInAction, INITIAL);
  const [petChoice, setPetChoice] = useState("");
  const [ownerMode, setOwnerMode] = useState<"existing" | "new">("existing");
  const isNewPet = petChoice === "__new__";
  const selected = owners.find((row) => row.pet_id === petChoice);
  const clients = Array.from(
    new Map(owners.map((row) => [row.client_id, row])).values(),
  );

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="mode" value="walk_in" />
      <input type="hidden" name="owner_mode" value={ownerMode} />
      <FormAlert state={state} />

      <Field label="Pilih hewan" htmlFor="walk-pet" error={state.errors?.pet_id} className="sm:col-span-2">
        <NativeSelect
          id="walk-pet"
          name="pet_id"
          required
          value={petChoice}
          onChange={(event) => setPetChoice(event.target.value)}
        >
          <option value="" disabled>
            Pilih hewan…
          </option>
          <option value="__new__">＋ Tambah hewan baru / lainnya…</option>
          {owners.map((row) => (
            <option key={row.pet_id} value={row.pet_id}>
              {row.pet_name} ({PET_SPECIES_LABEL[row.species as PetSpecies] ?? row.species}) ·{" "}
              {row.client_name}
            </option>
          ))}
        </NativeSelect>
        {selected && (
          <SummaryBox>
            <span className="font-medium">{selected.client_name}</span>
            <span className="text-muted-foreground tabular"> · {selected.client_phone}</span>
          </SummaryBox>
        )}
      </Field>

      {isNewPet && (
        <>
          <Field label="Nama hewan" htmlFor="walk-pet-name" error={state.errors?.name}>
            <Input id="walk-pet-name" name="pet_name" required placeholder="Contoh: Mochi" />
          </Field>
          <Field label="Spesies" htmlFor="walk-species" error={state.errors?.species}>
            <NativeSelect id="walk-species" name="species" required defaultValue="">
              <option value="" disabled>
                Pilih spesies…
              </option>
              {PET_SPECIES.map((species) => (
                <option key={species} value={species}>
                  {PET_SPECIES_LABEL[species]}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Ras (opsional)" htmlFor="walk-breed" error={state.errors?.breed}>
            <Input id="walk-breed" name="breed" placeholder="Contoh: Persia" />
          </Field>
          <Field label="Jenis kelamin" htmlFor="walk-sex" error={state.errors?.sex}>
            <NativeSelect id="walk-sex" name="sex" required defaultValue="tidak_diketahui">
              {PET_SEX.map((sex) => (
                <option key={sex} value={sex}>
                  {PET_SEX_LABEL[sex]}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Tanggal lahir (opsional)" htmlFor="walk-birth" error={state.errors?.birth_date}>
            <Input id="walk-birth" name="birth_date" type="date" max={new Date().toISOString().slice(0, 10)} />
          </Field>
          <Field label="Berat kg (opsional)" htmlFor="walk-weight" error={state.errors?.weight_kg}>
            <Input id="walk-weight" name="weight_kg" inputMode="decimal" placeholder="4.2" />
          </Field>

          <div className="sm:col-span-2">
            <p className="text-muted-foreground mb-1.5 text-xs font-semibold tracking-widest uppercase">
              Klien
            </p>
            <div className="flex flex-wrap gap-1">
              {(["existing", "new"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setOwnerMode(mode)}
                  aria-pressed={ownerMode === mode}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                    ownerMode === mode
                      ? "bg-foreground text-background border-foreground"
                      : "text-muted-foreground hover:bg-muted",
                  )}
                >
                  {mode === "existing" ? "Klien terdaftar" : "Klien baru"}
                </button>
              ))}
            </div>
          </div>

          {ownerMode === "existing" ? (
            <Field
              label="Pilih klien"
              htmlFor="walk-owner"
              error={state.errors?.owner_id}
              className="sm:col-span-2"
            >
              <NativeSelect id="walk-owner" name="owner_id" required defaultValue="">
                <option value="" disabled>
                  Pilih klien…
                </option>
                {clients.map((row) => (
                  <option key={row.client_id} value={row.client_id}>
                    {row.client_name} · {row.client_phone}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          ) : (
            <>
              <Field label="Nama klien" htmlFor="walk-full-name" error={state.errors?.full_name}>
                <Input id="walk-full-name" name="full_name" required placeholder="Nama lengkap" />
              </Field>
              <Field label="WhatsApp" htmlFor="walk-phone" error={state.errors?.phone}>
                <Input id="walk-phone" name="phone" required inputMode="tel" placeholder="0812 3456 7890" />
              </Field>
              <Field label="Email" htmlFor="walk-email" error={state.errors?.email}>
                <Input id="walk-email" name="email" type="email" required placeholder="nama@email.com" />
              </Field>
              <Field label="Alamat (opsional)" htmlFor="walk-address" error={state.errors?.address}>
                <Input id="walk-address" name="address" placeholder="Alamat klien" />
              </Field>
            </>
          )}
        </>
      )}

      <Field label="Layanan" htmlFor="walk-service" error={state.errors?.service_id}>
        <ServiceSelect id="walk-service" services={services} />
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
export function BookingCheckInForm({
  bookings,
  services,
}: {
  bookings: ConfirmedVisitRow[];
  services: VisitServiceOption[];
}) {
  const [state, action, pending] = useActionState(checkInAction, INITIAL);
  const [visitId, setVisitId] = useState("");
  const selected = bookings.find((row) => row.id === visitId);

  if (bookings.length === 0) {
    return <p className="text-muted-foreground text-sm">Tidak ada booking terkonfirmasi untuk hari ini.</p>;
  }

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="mode" value="booking" />
      <FormAlert state={state} />
      <Field label="Booking terkonfirmasi" htmlFor="book-visit" error={state.errors?.visit_id} className="sm:col-span-2">
        <NativeSelect
          id="book-visit"
          name="visit_id"
          required
          value={visitId}
          onChange={(event) => setVisitId(event.target.value)}
        >
          <option value="" disabled>
            Pilih kunjungan…
          </option>
          {bookings.map((row) => (
            <option key={row.id} value={row.id}>
              {row.pet_name} · {row.client_name}
              {row.scheduled_at ? ` · ${wibClock(row.scheduled_at)}` : ""}
            </option>
          ))}
        </NativeSelect>
      </Field>

      {selected && (
        <SummaryBox>
          <p className="font-medium">
            {selected.pet_name} · {PET_SPECIES_LABEL[selected.species as PetSpecies] ?? selected.species} ·{" "}
            {selected.client_name}
          </p>
          <p className="text-muted-foreground tabular text-xs">{selected.client_phone}</p>
        </SummaryBox>
      )}

      {selected?.service_id ? (
        <p className="sm:col-span-2 text-sm">
          <span className="text-muted-foreground">Layanan: </span>
          {selected.service_name}
        </p>
      ) : selected ? (
        <Field
          label="Layanan"
          htmlFor="book-service"
          error={state.errors?.service_id}
          className="sm:col-span-2"
        >
          <ServiceSelect id="book-service" services={services} />
        </Field>
      ) : null}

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

/** Form triase: tanda vital + prioritas. Dipakai di panel pasien yang sudah dipanggil. */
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
          {pending ? "Menyimpan…" : "Simpan tanda vital"}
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