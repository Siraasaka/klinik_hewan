import Link from "next/link";
import { connection } from "next/server";
import { ChevronRight, PawPrint } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { requireStaff } from "@/lib/auth/session";
import { listOwners, listPetsForAdmin } from "@/lib/db/patients";
import { PET_SPECIES_LABEL, type PetSpecies } from "@/lib/domain/patient";
import { cn } from "@/lib/utils";
import { EditPetSheet, NewPetSheet } from "./pet-sheets";

export const instant = false;

const ALL_STAFF = ["admin", "receptionist", "vet", "paramedic"];

const AVATAR_TONES = [
  "bg-pastel-peach text-[oklch(0.5_0.1_55)]",
  "bg-pastel-sky text-[oklch(0.5_0.12_240)]",
  "bg-pastel-lilac text-[oklch(0.5_0.13_300)]",
  "bg-pastel-mint text-primary",
];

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
        description={`${rows.length} hewan${q ? " cocok" : " terdaftar"}`}
      >
        {canWrite && <NewPetSheet owners={owners} />}
      </PageHeader>

      <Card className="gap-0 overflow-hidden py-0">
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
            <>
              {/* Mobile: kartu; tabel dengan min-w 640 tidak muat di HP. */}
              <ul className="divide-y lg:hidden">
                {rows.map((pet, index) => (
                  <li key={pet.id} className="flex items-center gap-3 px-5 py-3">
                    <Link
                      href={`/admin/pasien/hewan/${pet.id}`}
                      className="flex min-w-0 flex-1 items-center gap-3"
                    >
                      <span
                        className={cn(
                          "grid size-10 shrink-0 place-items-center rounded-full text-sm font-bold uppercase",
                          AVATAR_TONES[index % AVATAR_TONES.length],
                        )}
                      >
                        {pet.name.trim().charAt(0)}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate font-semibold capitalize">{pet.name}</span>
                        <span className="text-muted-foreground block truncate text-xs capitalize">
                          {speciesLabel(pet.species)}
                          {pet.breed ? ` · ${pet.breed}` : ""}
                        </span>
                        <span className="text-muted-foreground mt-0.5 block truncate text-xs">
                          {pet.client_name} ·{" "}
                          <span className="tabular-nums">{pet.client_phone}</span>
                        </span>
                      </span>
                    </Link>
                    <div className="flex shrink-0 items-center gap-1">
                      {canWrite && <EditPetSheet pet={pet} />}
                      <Link
                        href={`/admin/pasien/hewan/${pet.id}`}
                        aria-label={`Buka ${pet.name}`}
                        className="text-muted-foreground hover:text-foreground grid size-8 place-items-center rounded-lg"
                      >
                        <ChevronRight className="size-4" />
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="bg-muted/60 text-muted-foreground border-b text-left text-xs tracking-wide uppercase">
                    <th className="px-5 py-2.5 font-semibold">Hewan</th>
                    <th className="px-3 py-2.5 font-semibold">Klien</th>
                    <th className="px-5 py-2.5"><span className="sr-only">Aksi</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((pet, index) => (
                    <tr key={pet.id} className="hover:bg-muted/30 border-b last:border-b-0">
                      <td className="px-5 py-3">
                        <Link href={`/admin/pasien/hewan/${pet.id}`} className="group flex items-center gap-3">
                          <span
                            className={cn(
                              "grid size-10 shrink-0 place-items-center rounded-full text-sm font-bold uppercase",
                              AVATAR_TONES[index % AVATAR_TONES.length],
                            )}
                          >
                            {pet.name.trim().charAt(0)}
                          </span>
                          <span className="min-w-0">
                            <span className="group-hover:text-primary block font-semibold capitalize">{pet.name}</span>
                            <span className="text-muted-foreground block truncate text-xs capitalize">
                              {speciesLabel(pet.species)}
                              {pet.breed ? ` · ${pet.breed}` : ""}
                            </span>
                          </span>
                        </Link>
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-medium">{pet.client_name}</p>
                        <p className="text-muted-foreground text-xs tabular-nums">{pet.client_phone}</p>
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center justify-end gap-1">
                          {canWrite && <EditPetSheet pet={pet} />}
                          <Link
                            href={`/admin/pasien/hewan/${pet.id}`}
                            aria-label={`Buka ${pet.name}`}
                            className="text-muted-foreground hover:text-foreground grid size-8 place-items-center rounded-lg"
                          >
                            <ChevronRight className="size-4" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
