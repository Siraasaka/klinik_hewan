import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, Pencil, RotateCcw, Trash2, Users } from "lucide-react";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { FormSheet } from "@/components/form-sheet";
import { PageHeader } from "@/components/page-header";
import { SearchField } from "@/components/search-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requireStaff } from "@/lib/auth/session";
import { listOwners } from "@/lib/db/patients";
import { cn } from "@/lib/utils";
import { archiveOwnerAction, restoreOwnerAction } from "../actions";
import { OwnerForm } from "../forms";

export const instant = false;

const RESTORE_ERROR: Record<string, string> = {
  nomor: "Nomor telepon klien ini sudah dipakai klien aktif lain. Arsipkan klien tersebut dulu.",
  hewan: "Ada nama hewan yang bentrok dengan hewan aktif. Rapikan dulu sebelum memulihkan.",
  umum: "Gagal memulihkan klien. Coba lagi.",
};

export default async function KlienPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; arsip?: string; gagal?: string }>;
}) {
  await connection();
  const staff = await requireStaff();
  const { q = "", arsip, gagal } = await searchParams;
  const archived = arsip === "1";
  const rows = await listOwners(q, archived);
  const canWrite = ["admin", "receptionist"].includes(staff.role);
  const restoreError = gagal ? (RESTORE_ERROR[gagal] ?? RESTORE_ERROR.umum) : null;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <PageHeader
        title="Klien"
        description={
          archived
            ? "Klien arsip. Memulihkan klien ikut memulihkan hewan yang diarsipkan bersamanya."
            : "Data klien. Setiap klien bisa punya banyak hewan."
        }
      >
        {canWrite && !archived && (
          <FormSheet
            label="Tambah klien"
            title="Tambah klien baru"
            description="Nomor WhatsApp dipakai untuk pengingat dan konfirmasi."
          >
            <OwnerForm redirectTo="/admin/pasien/klien" />
          </FormSheet>
        )}
      </PageHeader>

      <div className="flex gap-1 border-b">
        {(
          [
            ["Aktif", false],
            ["Diarsipkan", true],
          ] as const
        ).map(([label, value]) => (
          <Link
            key={label}
            href={value ? "/admin/pasien/klien?arsip=1" : "/admin/pasien/klien"}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm",
              archived === value
                ? "border-primary text-foreground font-medium"
                : "text-muted-foreground hover:text-foreground border-transparent",
            )}
          >
            {label}
          </Link>
        ))}
      </div>

      <SearchField
        q={q}
        action="/admin/pasien/klien"
        params={{ arsip: archived ? "1" : "" }}
        placeholder="Cari nama atau nomor WhatsApp…"
        ariaLabel="Cari klien"
        className="max-w-sm"
      />

      {restoreError && (
        <p
          role="alert"
          className="border-destructive/30 bg-destructive/10 text-destructive rounded-lg border px-3 py-2 text-sm"
        >
          {restoreError}
        </p>
      )}

      <Card>
        <CardContent className="px-0">
          {rows.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <Users className="text-muted-foreground mx-auto size-8" />
              <p className="mt-3 font-medium">
                {q
                  ? "Tidak ada klien yang cocok"
                  : archived
                    ? "Tidak ada klien diarsipkan"
                    : "Belum ada klien"}
              </p>
              <p className="text-muted-foreground mt-1 text-sm">
                {q
                  ? "Coba kata kunci lain atau reset pencarian."
                  : archived
                    ? "Klien yang diarsipkan muncul di sini dan bisa dipulihkan."
                    : "Tambahkan klien lewat tombol di atas."}
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {rows.map((owner) => (
                <li
                  key={owner.id}
                  className="flex flex-wrap items-center gap-2 px-3 py-2 sm:px-5"
                >
                  {archived ? (
                    <div className="flex min-w-0 flex-1 items-center gap-3 px-2 py-1.5">
                      <span className="bg-muted text-muted-foreground grid size-10 shrink-0 place-items-center rounded-full">
                        <Users className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{owner.full_name}</p>
                        <p className="text-muted-foreground truncate text-sm">
                          <span className="tabular">{owner.phone}</span> ·{" "}
                          {owner.pet_count} hewan
                        </p>
                      </div>
                    </div>
                  ) : (
                    <Link
                      href={`/admin/pasien/klien/${owner.id}`}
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
                  )}

                  {archived
                    ? canWrite && (
                        <form action={restoreOwnerAction.bind(null, owner.id)}>
                          <Button type="submit" variant="outline" size="sm">
                            <RotateCcw className="size-4" />
                            Pulihkan
                          </Button>
                        </form>
                      )
                    : canWrite && (
                        <div className="flex items-center gap-1">
                          <FormSheet
                            label="Ubah"
                            title={`Ubah ${owner.full_name}`}
                            variant="outline"
                            size="sm"
                            icon={<Pencil className="size-4" />}
                            iconOnlyOnMobile
                          >
                            <OwnerForm
                              owner={owner}
                              redirectTo="/admin/pasien/klien"
                            />
                          </FormSheet>
                          <form action={archiveOwnerAction.bind(null, owner.id)}>
                            <ConfirmSubmit
                              label="Arsipkan"
                              message={`Arsipkan ${owner.full_name}? Semua hewannya ikut diarsipkan.`}
                            >
                              <Trash2 className="size-4" />
                              <span className="hidden sm:inline">Arsipkan</span>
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
