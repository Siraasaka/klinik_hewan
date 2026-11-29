"use client";

import { useActionState, useEffect, useState } from "react";
import { Pencil } from "lucide-react";
import { FormSheet } from "@/components/form-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { FormState } from "@/lib/action";
import { PET_SEX, PET_SEX_LABEL, PET_SPECIES, PET_SPECIES_LABEL } from "@/lib/domain/patient";
import { addOwnPetAction, updateOwnProfileAction } from "./actions";

const SELECT = "border-input bg-background h-10 w-full rounded-lg border px-3 text-sm";

function Field({ id, label, error, children }: { id: string; label: string; error?: string[]; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error?.[0] && (
        <p role="alert" className="text-destructive text-xs">
          {error[0]}
        </p>
      )}
    </div>
  );
}

/** Tutup sheet setelah simpan berhasil. */
function useCloseOnSuccess(state: FormState, close: () => void) {
  useEffect(() => {
    if (state.ok) close();
  }, [state, close]);
}

export function EditProfileSheet({ owner }: { owner: { full_name: string; phone: string | null; address: string | null } }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(updateOwnProfileAction, { ok: false } as FormState);
  useCloseOnSuccess(state, () => setOpen(false));

  return (
    <FormSheet open={open} onOpenChange={setOpen} label="Ubah" title="Ubah data" variant="ghost" size="sm" icon={<Pencil className="size-4" />}>
      <form action={action} className="space-y-4">
        {state.message && !state.ok && <p role="alert" className="text-destructive text-sm">{state.message}</p>}
        <Field id="full_name" label="Nama" error={state.errors?.full_name}>
          <Input id="full_name" name="full_name" defaultValue={owner.full_name} autoComplete="name" required />
        </Field>
        <Field id="phone" label="Nomor WhatsApp" error={state.errors?.phone}>
          <Input id="phone" name="phone" type="tel" inputMode="tel" defaultValue={owner.phone ?? ""} autoComplete="tel" required />
        </Field>
        <Field id="address" label="Alamat (opsional)" error={state.errors?.address}>
          <Input id="address" name="address" defaultValue={owner.address ?? ""} autoComplete="street-address" />
        </Field>
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? "Menyimpan…" : "Simpan"}
        </Button>
      </form>
    </FormSheet>
  );
}

export function AddPetSheet() {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(addOwnPetAction, { ok: false } as FormState);
  useCloseOnSuccess(state, () => setOpen(false));

  return (
    <FormSheet open={open} onOpenChange={setOpen} label="Tambah hewan" variant="outline" size="sm">
      <form action={action} className="space-y-4">
        {state.message && !state.ok && <p role="alert" className="text-destructive text-sm">{state.message}</p>}
        <Field id="pet_name" label="Nama hewan" error={state.errors?.name}>
          <Input id="pet_name" name="name" required />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field id="species" label="Jenis" error={state.errors?.species}>
            <select id="species" name="species" defaultValue="" className={SELECT} required>
              <option value="" disabled>Pilih</option>
              {PET_SPECIES.map((s) => <option key={s} value={s}>{PET_SPECIES_LABEL[s]}</option>)}
            </select>
          </Field>
          <Field id="sex" label="Kelamin" error={state.errors?.sex}>
            <select id="sex" name="sex" defaultValue="" className={SELECT} required>
              <option value="" disabled>Pilih</option>
              {PET_SEX.map((s) => <option key={s} value={s}>{PET_SEX_LABEL[s]}</option>)}
            </select>
          </Field>
        </div>
        <Field id="breed" label="Ras (opsional)" error={state.errors?.breed}>
          <Input id="breed" name="breed" />
        </Field>
        <Field id="birth_date" label="Tanggal lahir (opsional)" error={state.errors?.birth_date}>
          <Input id="birth_date" name="birth_date" type="date" />
        </Field>
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? "Menyimpan…" : "Tambah hewan"}
        </Button>
      </form>
    </FormSheet>
  );
}
