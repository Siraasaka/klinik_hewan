import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, Pencil, Search, Trash2, Users } from "lucide-react";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { FormSheet } from "@/components/form-sheet";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requireStaff } from "@/lib/auth/session";
import { listOwners } from "@/lib/db/patients";
import { archiveOwnerAction } from "../actions";
import { OwnerForm } from "../forms";

export const instant = false;

export default async function PemilikPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  await connection();
  const staff = await requireStaff();
  const { q = "" } = await searchParams;
  const rows = await listOwners(q);
  const canWrite = ["owner", "admin", "receptionist"].includes(staff.role);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <PageHeader
        title="Pemilik"
        description="Data pemilik hewan. Setiap pemilik bisa punya banyak hewan."
      >
        {canWrite && (
          <FormSheet
            label="Tambah pemilik"
            title="Tambah pemilik baru"
            description="Nomor WhatsApp dipakai untuk pengingat dan konfirmasi."
          >
            <OwnerForm redirectTo="/admin/pasien/pemilik" />
          </FormSheet>
        )}
      </PageHeader>

      <form
        action="/admin/pasien/pemilik"
        method="get"
        className="flex flex-wrap gap-2"
      >
        <Input
          name="q"
          defaultValue={q}
          placeholder="Cari nama atau nomor WhatsApp…"
          aria-label="Cari pemilik"
          className="max-w-sm"
        />
        <Button type="submit" variant="outline">
          <Search className="size-4" />
          Cari
        </Button>
        {q && (
          <Button variant="ghost" asChild>
            <Link href="/admin/pasien/pemilik">Reset</Link>
          </Button>
        )}
      </form>

      <Card>
        <CardContent className="px-0">
          {rows.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <Users className="text-muted-foreground mx-auto size-8" />
              <p className="mt-3 font-medium">
                {q ? "Tidak ada pemilik yang cocok" : "Belum ada pemilik"}
              </p>
              <p className="text-muted-foreground mt-1 text-sm">
                {q
                  ? "Coba kata kunci lain atau reset pencarian."
                  : "Tambahkan pemilik lewat tombol di atas."}
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {rows.map((owner) => (
                <li
                  key={owner.id}
                  className="flex flex-wrap items-center gap-2 px-3 py-2 sm:px-5"
                >
                  <Link
                    href={`/admin/pasien/pemilik/${owner.id}`}
                    className="hover:bg-muted/50 flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-1.5 transition-colors"
                  >
                    <span className="bg-accent text-accent-foreground grid size-10 shrink-0 place-items-center rounded-full">
                      <Users className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{owner.full_name}</p>
                      <p className="text-muted-foreground truncate text-sm">
                        <span className="tabular">{owner.phone}</span> ·{" "}
                        {owner.pet_count} hewan
                      </p>
                    </div>
                    <ArrowRight className="text-muted-foreground size-4 shrink-0" />
                  </Link>

                  {canWrite && (
                    <div className="flex items-center gap-1">
                      <FormSheet
                        label="Ubah"
                        title={`Ubah ${owner.full_name}`}
                        variant="outline"
                        size="sm"
                        icon={<Pencil className="size-4" />}
                      >
                        <OwnerForm
                          owner={owner}
                          redirectTo="/admin/pasien/pemilik"
                        />
                      </FormSheet>
                      <form action={archiveOwnerAction.bind(null, owner.id)}>
                        <ConfirmSubmit
                          message={`Arsipkan ${owner.full_name}? Semua hewannya ikut diarsipkan.`}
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
