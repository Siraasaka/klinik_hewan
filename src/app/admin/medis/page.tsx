import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Search, FileText, ShieldAlert } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/pagination";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireStaff } from "@/lib/auth/session";
import { listMedicalRecordArchive } from "@/lib/db/medical-records";
import { PET_SPECIES_LABEL, type PetSpecies } from "@/lib/domain/patient";
import { PAGE_SIZE, parsePage } from "@/lib/domain/pagination";
import type { StaffRole } from "@/lib/nav";

export const instant = false;

/** Peran yang boleh membuka rekam medis — sejalan dengan policy RLS baca. */
const READ_ROLES: readonly StaffRole[] = ["admin", "vet", "paramedic"];
function NoAccessNotice() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <h1 className="font-heading text-2xl font-semibold">Rekam Medis</h1>
      <Card className="border-warning/40 bg-warning/5">
        <CardContent className="space-y-2 py-10 text-center">
          <ShieldAlert className="mx-auto size-10 text-warning" aria-hidden="true" />
          <p className="font-medium">Akses terbatas</p>
          <p className="text-muted-foreground text-sm">
            Rekam medis hanya dapat dibuka oleh owner, admin, dokter, dan
            paramedis.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

const ARCHIVE_DATE = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeZone: "Asia/Jakarta",
});

const ARCHIVE_TIME = new Intl.DateTimeFormat("id-ID", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

function archiveHref(query: string, page: number): string {
  const search = new URLSearchParams();
  if (query) search.set("q", query);
  if (page > 1) search.set("page", String(page));
  const params = search.toString();
  return params ? `/admin/medis?${params}` : "/admin/medis";
}

/**
 * Arsip semua rekam medis — seluruh waktu, terbaru dulu, dengan pencarian
 * nama hewan/klien. Setiap baris membuka ruang periksa kunjungannya.
 */
async function ArchivePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const { q = "", page: pageParam } = await searchParams;
  const requested = Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1);
  let { rows, total } = await listMedicalRecordArchive(q, requested);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = parsePage(String(requested), totalPages);
  if (page !== requested) {
    ({ rows, total } = await listMedicalRecordArchive(q, page));
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold">Rekam medis</h1>
        <p className="text-muted-foreground mt-1">
          Arsip seluruh rekam medis. Buka satu baris untuk melihat kunjungan dan
          catatan medisnya.
        </p>
      </div>

      <form action="/admin/medis" className="flex max-w-md items-center gap-2">
        <Input
          name="q"
          defaultValue={q}
          placeholder="Cari nama hewan atau klien"
          aria-label="Cari arsip rekam medis"
        />
        <Button type="submit" variant="outline">
          <Search className="size-4" />
          Cari
        </Button>
      </form>

      {rows.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <FileText className="text-muted-foreground/50 mx-auto size-10" />
            <p className="mt-3 font-medium">
              {q ? "Tidak ada rekam medis yang cocok" : "Belum ada rekam medis"}
            </p>
            <p className="text-muted-foreground mt-1 text-sm">
              {q
                ? `Tidak ada nama hewan atau klien yang cocok dengan “${q}”.`
                : "Rekam medis muncul di sini setelah dokter menyimpan catatan SOAP."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="px-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-6">Waktu</TableHead>
                  <TableHead>Hewan &amp; Klien</TableHead>
                  <TableHead className="hidden md:table-cell">Dokter</TableHead>
                  <TableHead className="hidden lg:table-cell">Asesmen</TableHead>
                  <TableHead className="pr-6 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="tabular pl-6">
                      <p>{ARCHIVE_DATE.format(new Date(row.created_at))}</p>
                      <p className="text-muted-foreground text-xs">
                        {ARCHIVE_TIME.format(new Date(row.created_at))} WIB
                      </p>
                    </TableCell>
                    <TableCell>
                      <Link
                        href={`/admin/pemeriksaan/${row.visit_id}`}
                        className="font-medium hover:underline"
                      >
                        {row.pet_name}
                      </Link>
                      <p className="text-muted-foreground text-xs">
                        {PET_SPECIES_LABEL[row.species as PetSpecies] ?? row.species} ·{" "}
                        {row.client_name}
                      </p>
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden md:table-cell">
                      {row.author_name ?? "—"}
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden lg:table-cell">
                      <p className="line-clamp-2 max-w-72">{row.assessment ?? "—"}</p>
                    </TableCell>
                    <TableCell className="pr-6 text-right">
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/admin/pemeriksaan/${row.visit_id}`}>Buka</Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="px-6">
              <Pagination
                page={page}
                totalPages={totalPages}
                totalItems={total}
                pageSize={PAGE_SIZE}
                hrefForPage={(target) => archiveHref(q, target)}
              />
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default async function MedisPage({
  searchParams,
}: {
  searchParams: Promise<{ visit_id?: string; q?: string; page?: string }>;
}) {
  await connection();
  const staff = await requireStaff();
  const { visit_id } = await searchParams;

  if (!READ_ROLES.includes(staff.role)) {
    return <NoAccessNotice />;
  }

  // Tautan lama `/admin/medis?visit_id=` → ruang periksa di menu Pemeriksaan.
  if (visit_id) redirect(`/admin/pemeriksaan/${visit_id}`);

  return <ArchivePage searchParams={searchParams} />;
}
