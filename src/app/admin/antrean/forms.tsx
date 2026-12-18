"use client";

import { useActionState, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { CalendarCheck, ChevronDown, PawPrint } from "lucide-react";
import { FormSheet } from "@/components/form-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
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
import {
  blockPastSlots,
  generateSlots,
  isoToWibInput,
  wibClock,
  wibDate,
  wibInputToIso,
  weekdayOfDate,
  type OccupiedSlot,
  type ScheduleRule,
  type Slot,
  type TimeOff,
} from "@/lib/domain/scheduling";
import { cn } from "@/lib/utils";
import {
  checkInAction,
  createStaffBookingAction,
  decideBookingAction,
  triageAction,
  updateBookingScheduleAction,
} from "./actions";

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

function petLabel(row: OwnerPetOption) {
  return `${row.pet_name} (${PET_SPECIES_LABEL[row.species as PetSpecies] ?? row.species}) · ${row.client_name}`;
}

function clientKey(owners: OwnerPetOption[]): OwnerPetOption[] {
  return Array.from(new Map(owners.map((row) => [row.client_id, row])).values());
}

function PetPicker({
  id,
  owners,
  value,
  onChange,
  invalid,
}: {
  id: string;
  owners: OwnerPetOption[];
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const selected = owners.find((row) => row.pet_id === value) ?? null;
  const needle = query.trim().toLowerCase();
  const digits = query.replace(/\D/g, "");
  const results = needle
    ? owners.filter(
        (row) =>
          row.pet_name.toLowerCase().includes(needle) ||
          row.client_name.toLowerCase().includes(needle) ||
          (row.client_email ?? "").toLowerCase().includes(needle) ||
          (digits.length >= 3 && row.client_phone.replace(/\D/g, "").includes(digits)),
      )
    : owners;

  const pick = (petId: string) => {
    onChange(petId);
    setOpen(false);
    setQuery("");
  };

  return (
    <>
      <input type="hidden" name="pet_id" value={value} />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            id={id}
            type="button"
            className={cn(
              "flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-input bg-card px-2.5 text-left text-sm md:h-9",
              "outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
              "dark:bg-input/30",
              invalid && "border-destructive",
            )}
          >
            <span className={cn("truncate", !selected && "text-muted-foreground")}>
              {selected ? petLabel(selected) : value === "__new__" ? "Hewan baru" : "Pilih hewan…"}
            </span>
            <ChevronDown className="text-muted-foreground size-4 shrink-0" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-(--radix-popover-trigger-width) p-2">
          <Input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari nama hewan, pemilik, HP, atau email…"
            aria-label="Cari hewan"
            className="h-9"
          />
          <ul className="mt-2 max-h-64 overflow-y-auto">
            {results.slice(0, 50).map((row) => (
              <li key={row.pet_id}>
                <button
                  type="button"
                  onClick={() => pick(row.pet_id)}
                  className="hover:bg-muted w-full rounded-md px-2 py-1.5 text-left"
                >
                  <span className="block truncate text-sm">{petLabel(row)}</span>
                  <span className="text-muted-foreground tabular block text-xs">
                    {row.client_phone}
                    {row.client_email ? ` · ${row.client_email}` : ""}
                  </span>
                </button>
              </li>
            ))}
            {results.length === 0 && (
              <li className="text-muted-foreground px-2 py-3 text-center text-xs">
                Tidak ada hewan yang cocok.
              </li>
            )}
            {results.length > 50 && (
              <li className="text-muted-foreground px-2 py-1 text-xs">
                {results.length} hasil — persempit pencarian.
              </li>
            )}
          </ul>
          <button
            type="button"
            onClick={() => pick("__new__")}
            className="hover:bg-muted text-primary mt-1 w-full rounded-md px-2 py-2 text-left text-sm"
          >
            ＋ Tambah hewan baru / lainnya…
          </button>
        </PopoverContent>
      </Popover>
    </>
  );
}

function ClientPicker({
  id,
  owners,
  value,
  onChange,
  invalid,
}: {
  id: string;
  owners: OwnerPetOption[];
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const clients = clientKey(owners);
  const selected = clients.find((row) => row.client_id === value) ?? null;
  const needle = query.trim().toLowerCase();
  const digits = query.replace(/\D/g, "");
  const results = needle
    ? clients.filter(
        (row) =>
          row.client_name.toLowerCase().includes(needle) ||
          (row.client_email ?? "").toLowerCase().includes(needle) ||
          (digits.length >= 3 && row.client_phone.replace(/\D/g, "").includes(digits)),
      )
    : clients;

  const pick = (clientId: string) => {
    onChange(clientId);
    setOpen(false);
    setQuery("");
  };

  return (
    <>
      <input type="hidden" name="owner_id" value={value} />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            id={id}
            type="button"
            className={cn(
              "flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-input bg-card px-2.5 text-left text-sm md:h-9",
              "outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
              "dark:bg-input/30",
              invalid && "border-destructive",
            )}
          >
            <span className={cn("truncate", !selected && "text-muted-foreground")}>
              {selected ? `${selected.client_name} · ${selected.client_phone}` : "Pilih klien…"}
            </span>
            <ChevronDown className="text-muted-foreground size-4 shrink-0" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-(--radix-popover-trigger-width) p-2">
          <Input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari nama, HP, atau email klien…"
            aria-label="Cari klien"
            className="h-9"
          />
          <ul className="mt-2 max-h-64 overflow-y-auto">
            {results.slice(0, 50).map((row) => (
              <li key={row.client_id}>
                <button
                  type="button"
                  onClick={() => pick(row.client_id)}
                  className="hover:bg-muted w-full rounded-md px-2 py-1.5 text-left"
                >
                  <span className="block truncate text-sm">{row.client_name}</span>
                  <span className="text-muted-foreground tabular block text-xs">
                    {row.client_phone}
                    {row.client_email ? ` · ${row.client_email}` : ""}
                  </span>
                </button>
              </li>
            ))}
            {results.length === 0 && (
              <li className="text-muted-foreground px-2 py-3 text-center text-xs">
                Tidak ada klien yang cocok.
              </li>
            )}
          </ul>
        </PopoverContent>
      </Popover>
    </>
  );
}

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

type CheckInFormProps = {
  owners: OwnerPetOption[];
  doctors: DoctorOption[];
  services: VisitServiceOption[];
  bookings: ConfirmedVisitRow[];
  onSuccess?: () => void;
};

export function CheckInForm({
  owners,
  doctors,
  services,
  bookings,
  onSuccess,
}: CheckInFormProps) {
  const [mode, setMode] = useState<CheckInMode>("walk_in");

  return (
    <div className="space-y-4">
      <ModeChoice mode={mode} onChange={setMode} />
      {mode === "walk_in" ? (
        <WalkInForm
          owners={owners}
          doctors={doctors}
          services={services}
          onSuccess={onSuccess}
        />
      ) : (
        <BookingCheckInForm bookings={bookings} services={services} onSuccess={onSuccess} />
      )}
    </div>
  );
}

export function CheckInSheet(props: CheckInFormProps) {
  const [open, setOpen] = useState(false);

  return (
    <FormSheet
      label="Tambah pasien"
      title="Tambah pasien ke antrean"
      open={open}
      onOpenChange={setOpen}
    >
      <CheckInForm {...props} onSuccess={() => setOpen(false)} />
    </FormSheet>
  );
}

export type BookingEdit = {
  id: string;
  petId: string;
  serviceId: string | null;
  doctorId: string | null;
  scheduledAt: string;
  chiefComplaint: string | null;
};

export type BookingOptions = {
  owners: OwnerPetOption[];
  doctors: DoctorOption[];
  services: VisitServiceOption[];
  rules: ScheduleRule[];
  timeOff: TimeOff[];
  occupied: OccupiedSlot[];
  minDate: string;
  maxDate: string;
  defaultDate?: string;
  editVisit?: BookingEdit;
};

function NewPetFields({
  prefix,
  owners,
  errors,
  ownerMode,
  setOwnerMode,
  clientChoice,
  setClientChoice,
}: {
  prefix: string;
  owners: OwnerPetOption[];
  errors?: Record<string, string[]>;
  ownerMode: "existing" | "new";
  setOwnerMode: (mode: "existing" | "new") => void;
  clientChoice: string;
  setClientChoice: (value: string) => void;
}) {
  const id = (suffix: string) => `${prefix}-${suffix}`;

  return (
    <>
      <Field label="Nama hewan" htmlFor={id("pet-name")} error={errors?.name}>
        <Input id={id("pet-name")} name="pet_name" required placeholder="Contoh: Mochi" />
      </Field>
      <Field label="Spesies" htmlFor={id("species")} error={errors?.species}>
        <NativeSelect id={id("species")} name="species" required defaultValue="">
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
      <Field label="Ras (opsional)" htmlFor={id("breed")} error={errors?.breed}>
        <Input id={id("breed")} name="breed" placeholder="Contoh: Persia" />
      </Field>
      <Field label="Jenis kelamin" htmlFor={id("sex")} error={errors?.sex}>
        <NativeSelect id={id("sex")} name="sex" required defaultValue="tidak_diketahui">
          {PET_SEX.map((sex) => (
            <option key={sex} value={sex}>
              {PET_SEX_LABEL[sex]}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Tanggal lahir (opsional)" htmlFor={id("birth")} error={errors?.birth_date}>
        <Input id={id("birth")} name="birth_date" type="date" max={new Date().toISOString().slice(0, 10)} />
      </Field>
      <Field label="Berat kg (opsional)" htmlFor={id("weight")} error={errors?.weight_kg}>
        <Input id={id("weight")} name="weight_kg" inputMode="decimal" placeholder="4.2" />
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
          htmlFor={id("owner")}
          error={errors?.owner_id}
          className="sm:col-span-2"
        >
          <ClientPicker
            id={id("owner")}
            owners={owners}
            value={clientChoice}
            onChange={setClientChoice}
            invalid={!!errors?.owner_id}
          />
        </Field>
      ) : (
        <>
          <Field label="Nama klien" htmlFor={id("full-name")} error={errors?.full_name}>
            <Input id={id("full-name")} name="full_name" required placeholder="Nama lengkap" />
          </Field>
          <Field label="WhatsApp" htmlFor={id("phone")} error={errors?.phone}>
            <Input id={id("phone")} name="phone" required inputMode="tel" placeholder="0812 3456 7890" />
          </Field>
          <Field label="Email" htmlFor={id("email")} error={errors?.email}>
            <Input id={id("email")} name="email" type="email" required placeholder="nama@email.com" />
          </Field>
          <Field label="Alamat (opsional)" htmlFor={id("address")} error={errors?.address}>
            <Input id={id("address")} name="address" placeholder="Alamat klien" />
          </Field>
        </>
      )}
    </>
  );
}

function WalkInFields({
  owners,
  doctors,
  services,
  onSuccess,
}: {
  owners: OwnerPetOption[];
  doctors: DoctorOption[];
  services: VisitServiceOption[];
  onSuccess?: () => void;
}) {
  const [state, action, pending] = useActionState(checkInAction, INITIAL);
  const [petChoice, setPetChoice] = useState("");
  const [clientChoice, setClientChoice] = useState("");
  const [ownerMode, setOwnerMode] = useState<"existing" | "new">("existing");
  const isNewPet = petChoice === "__new__";
  const selected = owners.find((row) => row.pet_id === petChoice);

  useEffect(() => {
    if (state.ok) onSuccess?.();
  }, [state.ok, onSuccess]);

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="mode" value="walk_in" />
      <input type="hidden" name="owner_mode" value={ownerMode} />
      <FormAlert state={state} />

      <Field label="Pilih hewan" htmlFor="walk-pet" error={state.errors?.pet_id} className="sm:col-span-2">
        <PetPicker
          id="walk-pet"
          owners={owners}
          value={petChoice}
          onChange={setPetChoice}
          invalid={!!state.errors?.pet_id}
        />
        {selected && (
          <SummaryBox>
            <span className="font-medium">{selected.client_name}</span>
            <span className="text-muted-foreground tabular"> · {selected.client_phone}</span>
          </SummaryBox>
        )}
      </Field>

      {isNewPet && (
        <NewPetFields
          prefix="walk"
          owners={owners}
          errors={state.errors}
          ownerMode={ownerMode}
          setOwnerMode={setOwnerMode}
          clientChoice={clientChoice}
          setClientChoice={setClientChoice}
        />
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

export function WalkInForm(props: {
  owners: OwnerPetOption[];
  doctors: DoctorOption[];
  services: VisitServiceOption[];
  onSuccess?: () => void;
  mode?: "walk_in" | "booking";
  booking?: BookingOptions;
}) {
  if (props.mode === "booking" && props.booking) {
    return (
      <BookingForm
        owners={props.owners}
        doctors={props.doctors}
        services={props.services}
        booking={props.booking}
        onSuccess={props.onSuccess}
      />
    );
  }
  return (
    <WalkInFields
      owners={props.owners}
      doctors={props.doctors}
      services={props.services}
      onSuccess={props.onSuccess}
    />
  );
}

function slotInstant(value: string): number {
  return new Date(value).getTime();
}

function overlaps(start: string, end: string, otherStart: string, otherEnd: string): boolean {
  return slotInstant(start) < slotInstant(otherEnd) && slotInstant(end) > slotInstant(otherStart);
}

function unavailableReason({
  doctorId,
  start,
  end,
  date,
  slot,
  rules,
  timeOff,
  occupied,
}: {
  doctorId: string;
  start: string;
  end: string;
  date: string;
  slot: Slot | undefined;
  rules: ScheduleRule[];
  timeOff: TimeOff[];
  occupied: OccupiedSlot[];
}): string | null {
  if (slot?.available) return null;
  if (
    slot &&
    timeOff.some(
      (entry) => entry.staff_id === doctorId && overlaps(start, end, entry.starts_at, entry.ends_at),
    )
  ) {
    return "Cuti";
  }
  if (
    slot &&
    occupied.some(
      (entry) => entry.doctor_id === doctorId && overlaps(start, end, entry.start, entry.end),
    )
  ) {
    return "Ada jadwal lain";
  }
  const weekday = weekdayOfDate(date);
  const dayRules = rules.filter(
    (rule) => rule.active && rule.staff_id === doctorId && rule.weekday === weekday,
  );
  if (dayRules.length === 0) return "Tidak praktik di jam ini";
  return "Di luar jam praktik";
}

function BookingForm({
  owners,
  doctors,
  services,
  booking,
  onSuccess,
}: {
  owners: OwnerPetOption[];
  doctors: DoctorOption[];
  services: VisitServiceOption[];
  booking: BookingOptions;
  onSuccess?: () => void;
}) {
  const editing = booking.editVisit;
  const initialSlot = editing ? wibInputToIso(isoToWibInput(editing.scheduledAt)) : "";
  const [state, action, pending] = useActionState(
    editing ? updateBookingScheduleAction : createStaffBookingAction,
    INITIAL,
  );
  const [date, setDate] = useState(
    editing ? wibDate(editing.scheduledAt) : (booking.defaultDate ?? booking.minDate),
  );
  const [slotStart, setSlotStart] = useState(initialSlot);
  const [doctorId, setDoctorId] = useState(editing?.doctorId ?? "");
  const [petChoice, setPetChoice] = useState(editing?.petId ?? "");
  const [clientChoice, setClientChoice] = useState("");
  const [ownerMode, setOwnerMode] = useState<"existing" | "new">("existing");

  useEffect(() => {
    if (state.ok) onSuccess?.();
  }, [state.ok, onSuccess]);

  const isNewPet = !editing && petChoice === "__new__";
  const selected = owners.find((row) => row.pet_id === petChoice) ?? null;
  const editService = editing
    ? (services.find((service) => service.id === editing.serviceId) ?? null)
    : null;
  const occupied = booking.occupied.filter(
    (entry) =>
      !(
        editing &&
        editing.doctorId === entry.doctor_id &&
        slotInstant(entry.start) === slotInstant(initialSlot)
      ),
  );

  let slots: Slot[] = [];
  try {
    slots = blockPastSlots(
      generateSlots({ date, rules: booking.rules, timeOff: booking.timeOff, occupied }),
    );
  } catch {
    slots = [];
  }

  const starts = Array.from(new Set(slots.map((slot) => slot.start)));
  const availableStarts = new Set(
    slots.filter((slot) => slot.available).map((slot) => slot.start),
  );
  const chosenSlot = slots.find((slot) => slot.doctor_id === doctorId && slot.start === slotStart);

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      {editing && <input type="hidden" name="visit_id" value={editing.id} />}
      <input type="hidden" name="owner_mode" value={ownerMode} />
      <input type="hidden" name="slot_start" value={slotStart} />
      <input type="hidden" name="slot_end" value={chosenSlot?.end ?? ""} />
      <input type="hidden" name="doctor_id" value={doctorId} />
      <FormAlert state={state} />

      <Field label="Tanggal" htmlFor="book-date" className="sm:col-span-2">
        <Input
          id="book-date"
          name="date"
          type="date"
          required
          min={booking.minDate}
          max={booking.maxDate}
          value={date}
          onChange={(event) => {
            setDate(event.target.value);
            setSlotStart("");
            setDoctorId("");
          }}
        />
      </Field>

      <div className="space-y-1.5 sm:col-span-2">
        <p className="text-sm font-medium">Jam</p>
        {starts.length === 0 ? (
          <p className="text-muted-foreground text-sm">Tidak ada jam praktik pada tanggal ini.</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {starts.map((start) => {
              const open = availableStarts.has(start);
              const active = slotStart === start;
              return (
                <button
                  key={start}
                  type="button"
                  disabled={!open}
                  aria-pressed={active}
                  onClick={() => {
                    if (start !== slotStart) setDoctorId("");
                    setSlotStart(start);
                  }}
                  className={cn(
                    "tabular rounded-lg border px-2.5 py-1.5 text-sm transition-colors",
                    active
                      ? "bg-foreground text-background border-foreground"
                      : "hover:bg-muted",
                    !open && "text-muted-foreground cursor-not-allowed opacity-40 line-through",
                  )}
                >
                  {start.slice(11, 16)}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="space-y-2 sm:col-span-2">
        <p className="text-sm font-medium">Dokter</p>
        {!slotStart ? (
          <p className="text-muted-foreground text-sm">Pilih jam dulu untuk melihat dokter.</p>
        ) : (
          <div className="space-y-1.5">
            {doctors.map((doctor) => {
              const slot = slots.find(
                (entry) => entry.doctor_id === doctor.id && entry.start === slotStart,
              );
              const reason = unavailableReason({
                doctorId: doctor.id,
                start: slotStart,
                end: slot?.end ?? slotStart,
                date,
                slot,
                rules: booking.rules,
                timeOff: booking.timeOff,
                occupied,
              });
              const disabled = reason !== null;
              return (
                <label
                  key={doctor.id}
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg border px-3 py-2 text-sm",
                    disabled ? "text-muted-foreground opacity-60" : "hover:bg-muted cursor-pointer",
                    doctorId === doctor.id && "border-primary bg-accent/60",
                  )}
                >
                  <input
                    type="radio"
                    name="doctor_choice"
                    value={doctor.id}
                    checked={doctorId === doctor.id}
                    disabled={disabled}
                    onChange={() => setDoctorId(doctor.id)}
                    className="size-4 accent-primary"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">
                      {doctor.full_name}
                      {doctor.title ? `, ${doctor.title}` : ""}
                    </span>
                    {reason && <span className="block text-xs">{reason}</span>}
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </div>

      <Field
        label="Pasien"
        htmlFor="book-pet"
        error={state.errors?.pet_id}
        className="sm:col-span-2"
      >
        {editing ? (
          <SummaryBox>
            <span className="font-medium">{selected ? petLabel(selected) : "Pasien terdaftar"}</span>
            {selected && (
              <span className="text-muted-foreground tabular">
                {" "}
                · {selected.client_phone}
              </span>
            )}
          </SummaryBox>
        ) : (
          <>
            <PetPicker
              id="book-pet"
              owners={owners}
              value={petChoice}
              onChange={setPetChoice}
              invalid={!!state.errors?.pet_id}
            />
            {selected && (
              <SummaryBox>
                <span className="font-medium">{selected.client_name}</span>
                <span className="text-muted-foreground tabular"> · {selected.client_phone}</span>
              </SummaryBox>
            )}
          </>
        )}
      </Field>

      {isNewPet && (
        <NewPetFields
          prefix="book"
          owners={owners}
          errors={state.errors}
          ownerMode={ownerMode}
          setOwnerMode={setOwnerMode}
          clientChoice={clientChoice}
          setClientChoice={setClientChoice}
        />
      )}

      <Field
        label="Layanan"
        htmlFor="book-service"
        error={state.errors?.service_id}
        className="sm:col-span-2"
      >
        {editing ? (
          <SummaryBox>{editService?.name ?? "Layanan tersimpan"}</SummaryBox>
        ) : (
          <ServiceSelect id="book-service" services={services} />
        )}
      </Field>

      <Field label="Keluhan" htmlFor="book-complaint" className="sm:col-span-2">
        <Input
          id="book-complaint"
          name="chief_complaint"
          defaultValue={editing?.chiefComplaint ?? ""}
          placeholder="Contoh: muntah sejak pagi"
        />
      </Field>

      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending || !slotStart || !doctorId}>
          {pending ? "Menyimpan…" : editing ? "Simpan jadwal" : "Simpan booking"}
        </Button>
      </div>
    </form>
  );
}

export function BookingCheckInForm({
  bookings,
  services,
  onSuccess,
}: {
  bookings: ConfirmedVisitRow[];
  services: VisitServiceOption[];
  onSuccess?: () => void;
}) {
  const [state, action, pending] = useActionState(checkInAction, INITIAL);
  const [visitId, setVisitId] = useState("");
  const selected = bookings.find((row) => row.id === visitId);

  useEffect(() => {
    if (state.ok) onSuccess?.();
  }, [state.ok, onSuccess]);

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

export function DecisionForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState(decideBookingAction, INITIAL);

  return (
    <form action={action} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <Textarea
        name="note"
        rows={1}
        placeholder="Catatan (opsional)"
        aria-label="Catatan keputusan"
        className="col-span-2 min-h-8 py-1 text-xs"
      />
      <NativeSelect name="decision" defaultValue="confirm" aria-label="Keputusan">
        <option value="confirm">Konfirmasi</option>
        <option value="reject">Tolak</option>
        <option value="cancel">Batalkan</option>
      </NativeSelect>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "…" : "Simpan"}
      </Button>
      {state.message && !state.ok && (
        <p role="alert" className="text-destructive col-span-2 text-xs">
          {state.message}
        </p>
      )}
    </form>
  );
}
