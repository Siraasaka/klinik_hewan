import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, PawPrint } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { requireStaff } from "@/lib/auth/session";
import { searchPatients } from "@/lib/db/patients";
import { PET_SPECIES_LABEL, type PetSpecies } from "@/lib/domain/patient";

export const instant = false;

function speciesLabel(value: string): string {
  return PET_SPECIES_LABEL[value as PetSpecies] ?? value;
}

export default async function HewanPage() {
  await connection();
  await requireStaff();
  const rows = await searchPatients("");

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Hewan</h1>
        <p className="text-muted-foreground mt-1">
          Daftar hewan terdaftar. Riwayat medis selalu menempel pada hewan.
        </p>
      </div>

      <Card>
        <CardContent className="px-0">
          {rows.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <PawPrint className="text-muted-foreground mx-auto size-8" />
              <p className="mt-3 font-medium">Belum ada hewan</p>
              <p className="text-muted-foreground mt-1 text-sm">
                Tambahkan hewan dari halaman pemilik.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {rows.map((row) => (
                // Detail hewan menyusul; sementara arahkan ke pemilik agar tidak 404.
                <li key={row.pet_id}>
                  <Link
                    href={`/admin/pasien/pemilik/${row.owner_id}`}
                    className="hover:bg-muted/50 flex items-center gap-3 px-5 py-3.5 transition-colors"
                  >
                    <span className="bg-accent text-accent-foreground grid size-10 shrink-0 place-items-center rounded-full">
                      <PawPrint className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">
                        {row.pet_name}{" "}
                        <span className="text-muted-foreground text-sm font-normal">
                          {speciesLabel(row.species)}
                          {row.breed ? ` · ${row.breed}` : ""}
                        </span>
                      </p>
                      <p className="text-muted-foreground truncate text-sm">
                        {row.owner_name} ·{" "}
                        <span className="tabular">{row.owner_phone}</span>
                      </p>
                    </div>
                    <ArrowRight className="text-muted-foreground size-4 shrink-0" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
