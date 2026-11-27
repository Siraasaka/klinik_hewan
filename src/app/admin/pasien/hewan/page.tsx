import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, PawPrint, Search, Trash2 } from "lucide-react";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requireStaff } from "@/lib/auth/session";
import { listOwners, listPetsForAdmin } from "@/lib/db/patients";
import { PET_SPECIES_LABEL, type PetSpecies } from "@/lib/domain/patient";
import { archivePetAction } from "../actions";
import { EditPetSheet, NewPetSheet } from "./pet-sheets";

export const instant = false;

const ALL_STAFF = ["owner", "admin", "receptionist", "vet", "paramedic"];

function speciesLabel(value: string): string {
  return PET_SPECIES_LABEL[value as PetSpecies] ?? value;
}

export default async function HewanPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  await connection();
  const staff = await requireStaff();
  const { q = "" } = await searchParams;
  const rows = await listPetsForAdmin(q);
  const canWrite = ALL_STAFF.includes(staff.role);
  const owners = canWrite ? await listOwners("") : [];

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <PageHeader
        title="Hewan"
        description="Daftar hewan terdaftar. Riwayat medis selalu menempel pada hewan."
      >
        {canWrite && <NewPetSheet owners={owners} />}
      </PageHeader>

      <form action="/admin/pasien/hewan" method="get" className="flex flex-wrap gap-2">
        <Input
          name="q"
          defaultValue={q}
          placeholder="Cari nama hewan, pemilik, atau nomor WhatsApp…"
          aria-label="Cari hewan"
          className="max-w-sm"
        />
        <Button type="submit" variant="outline">
          <Search className="size-4" />
          Cari
        </Button>
        {q && (
          <Button variant="ghost" asChild>
            <Link href="/admin/pasien/hewan">Reset</Link>
          </Button>
        )}
      </form>

      <Card>
        <CardContent className="px-0">
          {rows.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <PawPrint className="text-muted-foreground mx-auto size-8" />
              <p className="mt-3 font-medium">
                {q ? "Tidak ada hewan yang cocok" : "Belum ada hewan"}
              </p>
              <p className="text-muted-foreground mt-1 text-sm">
                {q
                  ? "Coba kata kunci lain atau reset pencarian."
                  : "Tambahkan hewan lewat tombol di atas."}
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {rows.map((pet) => (
                <li
                  key={pet.id}
                  className="flex flex-wrap items-center gap-2 px-3 py-2 sm:px-5"
                >
                  <Link
                    href={`/admin/pasien/hewan/${pet.id}`}
                    className="hover:bg-muted/50 flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-1.5 transition-colors"
                  >
                    <span className="bg-accent text-accent-foreground grid size-10 shrink-0 place-items-center rounded-full">
                      <PawPrint className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">
                        {pet.name}{" "}
                        <span className="text-muted-foreground text-sm font-normal">
                          {speciesLabel(pet.species)}
                          {pet.breed ? ` · ${pet.breed}` : ""}
                        </span>
                      </p>
                      <p className="text-muted-foreground truncate text-sm">
                        {pet.owner_name} ·{" "}
                        <span className="tabular">{pet.owner_phone}</span>
                      </p>
                    </div>
                    <ArrowRight className="text-muted-foreground size-4 shrink-0" />
                  </Link>

                  {canWrite && (
                    <div className="flex items-center gap-1">
                      <EditPetSheet pet={pet} />
                      <form action={archivePetAction.bind(null, pet.id)}>
                        <ConfirmSubmit
                          message={`Arsipkan ${pet.name}? Riwayat medisnya tetap tersimpan.`}
                        >
                          <Trash2 className="size-4" />
                          Arsipkan
                        </ConfirmSubmit>
                      </form>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
