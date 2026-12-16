"use client";

import { useActionState } from "react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { OwnerDetail, PetRecord } from "@/lib/db/patients";
import {
  ALLERGY_SEVERITY,
  ALLERGY_SEVERITY_LABEL,
  normalizePhone,
  PET_SEX,
  PET_SEX_LABEL,
  PET_SPECIES,
  PET_SPECIES_LABEL,
} from "@/lib/domain/patient";
import { cn } from "@/lib/utils";
import {
  addAllergyAction,
  addConditionAction,
  createOwnerAction,
  createPetAction,
  linkOwnerPortalAction,
  updateOwnerAction,
  updatePetAction,
  type PatientFormState,
} from "./actions";

const INITIAL: PatientFormState = { ok: false };

function FieldErrors({ error }: { error?: string[] }) {
  if (!error?.length) return null;
  return (
    <p role="alert" className="text-destructive text-xs">
      {error[0]}
    </p>
  );
}

function FormAlert({ state }: { state: PatientFormState }) {
  if (!state.message) return null;
  return (
    <p
      role="alert"
      className="border-destructive/30 bg-destructive/10 text-destructive rounded-lg border px-3 py-2 text-sm sm:col-span-2"
    >
      {state.message}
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
      <FieldErrors error={error} />
    </div>
  );
}

function TextInput({
  name,
  label,
  error,
  className,
  ...props
}: {
  name: string;
  label: string;
  error?: string[];
} & Omit<React.ComponentProps<typeof Input>, "name">) {
  return (
    <Field label={label} htmlFor={name} error={error} className={className}>
      <Input
        id={name}
        name={name}
        aria-invalid={Boolean(error?.length)}
        {...props}
      />
    </Field>
  );
}

function NativeSelect({
  className,
  ...props
}: React.ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "h-10 w-full rounded-lg border border-input bg-card md:h-9 px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:bg-input/30",
        className,
      )}
      {...props}
    />
  );
}

function Submit({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Menyimpan…" : children}
    </Button>
  );
}

export function OwnerForm({
  owner,
  redirectTo,
}: {
  owner?: OwnerDetail;
  redirectTo?: string;
}) {
  const action = owner
    ? updateOwnerAction.bind(null, owner.id)
    : createOwnerAction;
  const [state, formAction, pending] = useActionState(action, INITIAL);

  return (
    <form action={formAction} className="grid gap-4 sm:grid-cols-2">
      {redirectTo && <input type="hidden" name="redirectTo" value={redirectTo} />}
      <FormAlert state={state} />
      <TextInput
        name="full_name"
        label="Nama lengkap"
        required
        autoComplete="name"
        defaultValue={owner?.full_name}
        error={state.errors?.full_name}
      />
      <TextInput
        name="phone"
        label="Nomor WhatsApp"
        required
        inputMode="tel"
        placeholder="0812 3456 7890"
        defaultValue={owner?.phone}
        error={state.errors?.phone}
        onBlur={(event) => {
          event.currentTarget.value = normalizePhone(event.currentTarget.value);
        }}
      />
      <TextInput
        name="email"
        label="Email (opsional)"
        type="email"
        autoComplete="email"
        defaultValue={owner?.email ?? ""}
        error={state.errors?.email}
      />
      <TextInput
        name="address"
        label="Alamat (opsional)"
        defaultValue={owner?.address ?? ""}
        error={state.errors?.address}
      />
      <Field label="Catatan (opsional)" htmlFor="owner-notes" error={state.errors?.notes} className="sm:col-span-2">
        <Textarea id="owner-notes" name="notes" rows={2} defaultValue={owner?.notes ?? ""} />
      </Field>
      {!owner && (
        <Field
          label="Hewan (pisahkan dengan koma)"
          htmlFor="pet_names"
          error={state.errors?.pet_names}
          className="sm:col-span-2"
        >
          <Input id="pet_names" name="pet_names" placeholder="Moza, Mocha, Mochi" />
          <p className="text-muted-foreground text-xs">
            Langsung dibuatkan kartu hewan (spesies kucing). Detail tiap hewan dilengkapi lewat tombol Ubah.
          </p>
        </Field>
      )}
      <div className="sm:col-span-2">
        <Submit pending={pending}>{owner ? "Simpan perubahan" : "Simpan klien"}</Submit>
      </div>
    </form>
  );
}

export function LinkPortalForm({ ownerId }: { ownerId: string }) {
  const [state, formAction, pending] = useActionState(
    linkOwnerPortalAction.bind(null, ownerId),
    INITIAL,
  );

  return (
    <form action={formAction} className="space-y-3">
      <FormAlert state={state} />
      <TextInput
        name="email"
        label="Email akun portal"
        type="email"
        required
        autoComplete="email"
        placeholder="nama@email.com"
        error={state.errors?.email}
      />
      <Submit pending={pending}>Tautkan akun</Submit>
    </form>
  );
}

export function PetForm({
  ownerId,
  pet,
  redirectTo,
}: {
  ownerId: string;
  pet?: PetRecord;
  redirectTo?: string;
}) {
  const action = pet
    ? updatePetAction.bind(null, pet.id, ownerId)
    : createPetAction.bind(null, ownerId);
  const [state, formAction, pending] = useActionState(action, INITIAL);
  const prefix = pet?.id ?? "baru";

  return (
    <form action={formAction} className="grid gap-4 sm:grid-cols-2">
      {redirectTo && <input type="hidden" name="redirectTo" value={redirectTo} />}
      <FormAlert state={state} />
      <TextInput
        name="name"
        label="Nama hewan"
        required
        defaultValue={pet?.name}
        error={state.errors?.name}
      />
      <Field label="Spesies" htmlFor={`species-${prefix}`} error={state.errors?.species}>
        <NativeSelect
          id={`species-${prefix}`}
          name="species"
          defaultValue={pet?.species ?? "kucing"}
          aria-invalid={Boolean(state.errors?.species?.length)}
        >
          {PET_SPECIES.map((species) => (
            <option key={species} value={species}>
              {PET_SPECIES_LABEL[species]}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <TextInput name="breed" label="Ras (opsional)" defaultValue={pet?.breed ?? ""} error={state.errors?.breed} />
      <Field label="Jenis kelamin" htmlFor={`sex-${prefix}`} error={state.errors?.sex}>
        <NativeSelect
          id={`sex-${prefix}`}
          name="sex"
          defaultValue={pet?.sex ?? "tidak_diketahui"}
          aria-invalid={Boolean(state.errors?.sex?.length)}
        >
          {PET_SEX.map((sex) => (
            <option key={sex} value={sex}>
              {PET_SEX_LABEL[sex]}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <TextInput
        name="birth_date"
        label="Tanggal lahir (opsional)"
        type="date"
        defaultValue={pet?.birth_date ?? ""}
        error={state.errors?.birth_date}
      />
      <TextInput
        name="weight_kg"
        label="Berat (kg, opsional)"
        type="number"
        step="0.01"
        min="0.01"
        max="200"
        defaultValue={pet?.weight_kg == null ? "" : String(pet.weight_kg)}
        error={state.errors?.weight_kg}
      />
      <TextInput name="color" label="Warna (opsional)" defaultValue={pet?.color ?? ""} error={state.errors?.color} />
      <TextInput
        name="microchip"
        label="Microchip (opsional)"
        defaultValue={pet?.microchip ?? ""}
        error={state.errors?.microchip}
      />
      <Field label="Catatan (opsional)" htmlFor={`notes-${prefix}`} error={state.errors?.notes} className="sm:col-span-2">
        <Textarea id={`notes-${prefix}`} name="notes" rows={2} defaultValue={pet?.notes ?? ""} placeholder="Termasuk sudah/belum dikebiri, penanganan khusus, …" />
      </Field>
      <div className="sm:col-span-2">
        <Submit pending={pending}>{pet ? "Simpan perubahan" : "Simpan hewan"}</Submit>
      </div>
    </form>
  );
}

export function AllergyForm({ petId, ownerId }: { petId: string; ownerId: string }) {
  const [state, action, pending] = useActionState(
    addAllergyAction.bind(null, petId, ownerId),
    INITIAL,
  );

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <FormAlert state={state} />
      <TextInput name="allergen" label="Alergen" required error={state.errors?.allergen} />
      <Field label="Tingkat" htmlFor={`severity-${petId}`} error={state.errors?.severity}>
        <NativeSelect
          id={`severity-${petId}`}
          name="severity"
          defaultValue="sedang"
          aria-invalid={Boolean(state.errors?.severity?.length)}
        >
          {ALLERGY_SEVERITY.map((severity) => (
            <option key={severity} value={severity}>
              {ALLERGY_SEVERITY_LABEL[severity]}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field
        label="Reaksi (opsional)"
        htmlFor={`reaction-${petId}`}
        error={state.errors?.reaction}
        className="sm:col-span-2"
      >
        <Textarea id={`reaction-${petId}`} name="reaction" rows={2} />
      </Field>
      <div className="sm:col-span-2">
        <Submit pending={pending}>Tandai alergi</Submit>
      </div>
    </form>
  );
}

export function ConditionForm({ petId, ownerId }: { petId: string; ownerId: string }) {
  const [state, action, pending] = useActionState(
    addConditionAction.bind(null, petId, ownerId),
    INITIAL,
  );

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <FormAlert state={state} />
      <TextInput name="name" label="Nama kondisi" required error={state.errors?.name} />
      <TextInput
        name="diagnosed_on"
        label="Tanggal diagnosis (opsional)"
        type="date"
        error={state.errors?.diagnosed_on}
      />
      <Field
        label="Catatan (opsional)"
        htmlFor={`condition-notes-${petId}`}
        error={state.errors?.notes}
        className="sm:col-span-2"
      >
        <Textarea id={`condition-notes-${petId}`} name="notes" rows={2} />
      </Field>
      <div className="sm:col-span-2">
        <Submit pending={pending}>Tandai kondisi kronis</Submit>
      </div>
    </form>
  );
}
