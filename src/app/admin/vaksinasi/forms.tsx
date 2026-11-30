"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { PetOption, VaccineProgram } from "@/lib/db/vaccinations";
import type { FormState } from "@/lib/action";
import { createVaccinationAction } from "./actions";

export function VaccinationForm({ pets, programs, today, defaultPetId = "", defaultProgramId = "", visitId = "" }: { pets: PetOption[]; programs: VaccineProgram[]; today: string; defaultPetId?: string; defaultProgramId?: string; visitId?: string }) {
  const [state, action, pending] = useActionState(createVaccinationAction, { ok: false } satisfies FormState);
  return <form action={action} className="space-y-4 rounded-xl border bg-card p-5">
    {visitId && <input type="hidden" name="visit_id" value={visitId} />}
    <h2 className="font-heading text-base font-medium">Catat vaksin</h2>
    {state.message && <p role="alert" className={state.ok ? "text-primary text-sm" : "text-destructive text-sm"}>{state.message}</p>}
    <div className="grid gap-4 sm:grid-cols-2">
      <div><Label htmlFor="pet_id">Hewan</Label><select id="pet_id" name="pet_id" required defaultValue={defaultPetId} className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-2.5 text-sm md:h-9"><option value="">Pilih hewan</option>{pets.map((pet) => <option key={pet.id} value={pet.id}>{pet.name} · {pet.client_name}</option>)}</select></div>
      <div><Label htmlFor="program_id">Program vaksin</Label><select id="program_id" name="program_id" required defaultValue={defaultProgramId} className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-2.5 text-sm md:h-9"><option value="">Pilih program</option>{programs.map((program) => <option key={program.id} value={program.id}>{program.name}</option>)}</select></div>
      <div><Label htmlFor="administered_on">Tanggal pemberian</Label><Input id="administered_on" name="administered_on" type="date" defaultValue={today} required /></div>
      <div><Label htmlFor="certificate_number">Nomor sertifikat (opsional)</Label><Input id="certificate_number" name="certificate_number" /></div>
    </div>
    <div><Label htmlFor="notes">Catatan</Label><Textarea id="notes" name="notes" rows={2} /></div>
    <Button type="submit" disabled={pending}>{pending ? "Menyimpan…" : "Catat vaksin"}</Button>
  </form>;
}
