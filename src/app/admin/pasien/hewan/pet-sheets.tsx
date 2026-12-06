"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { FormSheet } from "@/components/form-sheet";
import { Label } from "@/components/ui/label";
import type { OwnerListRow, PetRecord } from "@/lib/db/patients";
import { PetForm } from "../forms";

const SELECT_CLASS =
  "border-input bg-card focus-visible:border-ring focus-visible:ring-ring/50 h-10 w-full rounded-lg border px-2.5 text-sm outline-none focus-visible:ring-3 md:h-9";

export function NewPetSheet({ owners }: { owners: OwnerListRow[] }) {
  const [ownerId, setOwnerId] = useState(owners[0]?.id ?? "");

  return (
    <FormSheet
      label="Tambah hewan"
      title="Tambah hewan"
      description="Pilih klien, lalu isi data hewan."
    >
      {owners.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          Belum ada klien. Tambahkan klien dulu di submenu Klien.
        </p>
      ) : (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="owner-select">Klien</Label>
            <select
              id="owner-select"
              value={ownerId}
              onChange={(event) => setOwnerId(event.target.value)}
              className={SELECT_CLASS}
            >
              {owners.map((owner) => (
                <option key={owner.id} value={owner.id}>
                  {owner.full_name} · {owner.phone}
                </option>
              ))}
            </select>
          </div>
          {ownerId && (
            <PetForm
              key={ownerId}
              ownerId={ownerId}
              redirectTo="/admin/pasien/hewan"
            />
          )}
        </div>
      )}
    </FormSheet>
  );
}

export function EditPetSheet({ pet }: { pet: PetRecord }) {
  return (
    <FormSheet
      label="Ubah"
      title={`Ubah ${pet.name}`}
      variant="outline"
      size="sm"
      icon={<Pencil className="size-4" />}
      iconOnlyOnMobile
    >
      <PetForm
        ownerId={pet.client_id}
        pet={pet}
        redirectTo="/admin/pasien/hewan"
      />
    </FormSheet>
  );
}
