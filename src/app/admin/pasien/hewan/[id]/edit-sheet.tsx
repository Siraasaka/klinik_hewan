"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { PetRecord } from "@/lib/db/patients";
import { PetForm } from "../../forms";

export function PetEditSheet({
  ownerId,
  pet,
}: {
  ownerId: string;
  pet: PetRecord;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="outline">
          <Pencil className="size-4" />
          Ubah
        </Button>
      </SheetTrigger>
      <SheetContent className="w-full sm:max-w-lg">
        <SheetHeader className="border-b px-6 py-5">
          <SheetTitle>Ubah data hewan</SheetTitle>
          <SheetDescription>
            Perubahan dicatat di audit log dan langsung dipakai di rekam medis.
          </SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto px-6 pb-8">
          <PetForm
            ownerId={ownerId}
            pet={pet}
            redirectTo={`/admin/pasien/hewan/${pet.id}`}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}
