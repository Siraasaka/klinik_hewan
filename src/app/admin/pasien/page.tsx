import Link from "next/link";
import { connection } from "next/server";
import { AlertTriangle, ArrowRight, PawPrint, Plus, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
          <h2 className="font-heading text-2xl font-semibold">Pasien</h2>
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
          className="h-9 max-w-sm"
        />
        <Button type="submit" variant="secondary">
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
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-6">Hewan</TableHead>
                  <TableHead>Pemilik</TableHead>
                  <TableHead className="hidden sm:table-cell">Telepon</TableHead>
                  <TableHead>Peringatan</TableHead>
                  <TableHead className="pr-6 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.pet_id}>
                    <TableCell className="pl-6">
                      <div className="flex items-center gap-2">
                        <span className="bg-secondary grid size-8 place-items-center rounded-full">
                          <PawPrint className="size-4" />
                        </span>
                        <div>
                          <p className="font-medium">{row.pet_name}</p>
                          <p className="text-muted-foreground text-xs">
                            {speciesLabel(row.species)}
                            {row.breed ? ` · ${row.breed}` : ""}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Link
                        href={`/admin/pasien/${row.owner_id}`}
                        className="hover:text-primary font-medium hover:underline"
                      >
                        {row.owner_name}
                      </Link>
                    </TableCell>
                    <TableCell className="tabular hidden sm:table-cell">
                      {row.owner_phone}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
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
                          <Badge variant="secondary">
                            {row.condition_count} kondisi
                          </Badge>
                        )}
                        {!row.has_severe_allergy &&
                          row.allergy_count === 0 &&
                          row.condition_count === 0 && (
                            <span className="text-muted-foreground text-xs">—</span>
                          )}
                      </div>
                    </TableCell>
                    <TableCell className="pr-6 text-right">
                      <Button variant="ghost" size="sm" asChild>
                        <Link href={`/admin/pasien/${row.owner_id}`}>
                          Buka
                          <ArrowRight className="size-3.5" />
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {canCreateOwner && (
        <Card id="tambah-pemilik" className="scroll-mt-20">
          <details>
            <summary className="cursor-pointer list-none px-4 py-3 text-sm font-medium">
              <span className="inline-flex items-center gap-2">
                <Plus className="size-4" />
                Tambah pemilik baru
              </span>
            </summary>
            <div className="border-t px-4 py-4">
              <OwnerForm />
            </div>
          </details>
        </Card>
      )}
    </div>
  );
}
