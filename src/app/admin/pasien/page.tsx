import Link from "next/link";
import { connection } from "next/server";
import { AlertTriangle, ArrowRight, PawPrint, Plus, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requireStaff } from "@/lib/auth/session";
import { searchPatients } from "@/lib/db/patients";
import { PET_SPECIES_LABEL, type PetSpecies } from "@/lib/domain/patient";
import { OwnerForm } from "./forms";

export const instant = false;

function speciesLabel(value: string): string {
  return PET_SPECIES_LABEL[value as PetSpecies] ?? value;
}

export default async function PasienPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  await connection();
  const staff = await requireStaff();
  const { q = "" } = await searchParams;
  const rows = await searchPatients(q);
  const canCreateOwner = ["owner", "admin", "receptionist"].includes(staff.role);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold">Pasien</h1>
          <p className="text-muted-foreground mt-1">
            Data pemilik dan hewan. Riwayat medis selalu menempel pada hewan.
          </p>
        </div>
        {canCreateOwner && (
          <Button asChild>
            <a href="#tambah-pemilik">
              <Plus className="size-4" />
              Tambah pemilik
            </a>
          </Button>
        )}
      </div>

      <form action="/admin/pasien" method="get" className="flex flex-wrap gap-2">
        <Input
          name="q"
          defaultValue={q}
          placeholder="Cari nama hewan, pemilik, atau nomor telepon…"
          aria-label="Cari pasien"
          className="max-w-sm"
        />
        <Button type="submit" variant="outline">
          <Search className="size-4" />
          Cari
        </Button>
        {q && (
          <Button variant="ghost" asChild>
            <Link href="/admin/pasien">Reset</Link>
          </Button>
        )}
      </form>

      <Card>
        <CardContent className="px-0">
          {rows.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <PawPrint className="text-muted-foreground mx-auto size-8" />
              <p className="mt-3 font-medium">
                {q ? "Tidak ada pasien yang cocok" : "Belum ada data pasien"}
              </p>
              <p className="text-muted-foreground mt-1 text-sm">
                {q
                  ? "Coba kata kunci lain atau reset pencarian."
                  : "Mulai dengan menambahkan pemilik, lalu tambahkan hewannya."}
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {rows.map((row) => (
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
                        {row.owner_name} · <span className="tabular">{row.owner_phone}</span>
                      </p>
                    </div>
                    <div className="hidden flex-wrap justify-end gap-1 sm:flex">
                      {row.has_severe_allergy && (
                        <Badge variant="destructive">
                          <AlertTriangle className="size-3" />
                          Alergi berat
                        </Badge>
                      )}
                      {!row.has_severe_allergy && row.allergy_count > 0 && (
                        <Badge variant="outline">{row.allergy_count} alergi</Badge>
                      )}
                      {row.condition_count > 0 && (
                        <Badge variant="secondary">{row.condition_count} kondisi</Badge>
                      )}
                    </div>
                    <ArrowRight className="text-muted-foreground size-4 shrink-0" />
                  </Link>
                  {(row.has_severe_allergy || row.allergy_count > 0) && (
                    <p className="text-destructive -mt-2 px-5 pb-3 pl-[4.25rem] text-xs sm:hidden">
                      {row.has_severe_allergy ? "Alergi berat" : `${row.allergy_count} alergi`}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {canCreateOwner && (
        <Card id="tambah-pemilik" className="scroll-mt-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Plus className="size-4" />
              Tambah pemilik baru
            </CardTitle>
          </CardHeader>
          <CardContent>
            <OwnerForm />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
