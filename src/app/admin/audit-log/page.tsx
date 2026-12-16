import { connection } from "next/server";
import { Download, ScrollText, ShieldAlert } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Pagination } from "@/components/pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireStaff } from "@/lib/auth/session";
import { listAuditLogs } from "@/lib/db/audit";
import { auditActionLabel, auditActorLabel, auditEntityLabel } from "@/lib/domain/audit";
import { PAGE_SIZE, parsePage } from "@/lib/domain/pagination";
import { STAFF_ROLE_LABEL, type StaffRole } from "@/lib/nav";
import { AuditDetail } from "./audit-detail";

export const instant = false;

const DATE = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeZone: "Asia/Jakarta",
});

const TIME = new Intl.DateTimeFormat("id-ID", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  timeZone: "Asia/Jakarta",
});

function roleLabel(role: string | null) {
  if (!role) return "Sistem";
  if (role === "client") return "Klien";
  return STAFF_ROLE_LABEL[role as StaffRole] ?? role;
}

export default async function AuditLogPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  await connection();
  const staff = await requireStaff();

  if (staff.role !== "admin") {
    return (
      <Card className="border-warning/40 bg-warning/5">
        <CardContent className="space-y-2 py-10 text-center">
          <ShieldAlert className="text-warning mx-auto size-10" aria-hidden="true" />
          <p className="font-medium">Akses terbatas</p>
          <p className="text-muted-foreground text-sm">
            Audit log hanya dapat dibuka oleh owner dan admin.
          </p>
        </CardContent>
      </Card>
    );
  }

  const { page: pageParam } = await searchParams;
  const requested = Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1);
  let { rows, total } = await listAuditLogs(requested);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = parsePage(String(requested), totalPages);
  if (page !== requested) {
    ({ rows, total } = await listAuditLogs(page));
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <PageHeader
        title="Audit log"
        description="Jejak aksi di sistem. Dihapus otomatis setiap tanggal 1."
      >
        <Button asChild variant="outline">
          <a href="/api/admin/audit-log.csv" download>
            <Download className="size-4" />
            Unduh CSV
          </a>
        </Button>
      </PageHeader>

      <Card>
        <CardContent className="px-0">
          {rows.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <ScrollText className="text-muted-foreground mx-auto size-8" />
              <p className="mt-3 font-medium">Belum ada aktivitas tercatat</p>
              <p className="text-muted-foreground mt-1 text-sm">
                Aksi sensitif seperti kunjungan, rekam medis, resep, stok, dan
                pembayaran akan muncul di sini.
              </p>
            </div>
          ) : (
            <>
              {/* Mobile: kartu ringkas; tabel 4 kolom tetap untuk layar lebar. */}
              <ul className="divide-y lg:hidden">
                {rows.map((row) => {
                  const actor = auditActorLabel(row.actor_name, row.actor_role);
                  return (
                    <li key={row.id} className="space-y-1 px-5 py-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium">
                            {auditActionLabel(row.action)}
                          </p>
                          <p className="text-muted-foreground font-mono text-[11px] break-all">
                            {row.action}
                          </p>
                        </div>
                        <AuditDetail row={row} actor={actor} />
                      </div>
                      <p className="text-muted-foreground text-xs">
                        {DATE.format(new Date(row.created_at))},{" "}
                        {TIME.format(new Date(row.created_at))} WIB · {actor} ·{" "}
                        {roleLabel(row.actor_role)}
                      </p>
                      {row.entity_id && (
                        <p className="text-muted-foreground font-mono text-[11px] break-all">
                          {auditEntityLabel(row.entity_type)} · {row.entity_id}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>

              <div className="hidden lg:block">
                <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-6">Waktu</TableHead>
                  <TableHead>Pengguna</TableHead>
                  <TableHead>Aksi</TableHead>
                  <TableHead className="hidden md:table-cell">Entitas</TableHead>
                  <TableHead className="pr-6 text-right">Detail</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => {
                  const actor = auditActorLabel(row.actor_name, row.actor_role);
                  return (
                    <TableRow key={row.id}>
                      <TableCell className="tabular pl-6">
                        <p>{DATE.format(new Date(row.created_at))}</p>
                        <p className="text-muted-foreground text-xs">
                          {TIME.format(new Date(row.created_at))} WIB
                        </p>
                      </TableCell>
                      <TableCell>
                        <p className="font-medium">{actor}</p>
                        <p className="text-muted-foreground text-xs">
                          {roleLabel(row.actor_role)}
                        </p>
                      </TableCell>
                      <TableCell>
                        <p className="font-medium">{auditActionLabel(row.action)}</p>
                        <p className="text-muted-foreground font-mono text-xs">
                          {row.action}
                        </p>
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        <Badge variant="outline">
                          {auditEntityLabel(row.entity_type)}
                        </Badge>
                        {row.entity_id && (
                          <p className="text-muted-foreground mt-1 max-w-40 truncate font-mono text-xs">
                            {row.entity_id}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="pr-6 text-right">
                        <AuditDetail row={row} actor={actor} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
                </Table>
              </div>
            </>
          )}

          <div className="px-6">
            <Pagination
              page={page}
              totalPages={totalPages}
              totalItems={total}
              pageSize={PAGE_SIZE}
              hrefForPage={(target) => `/admin/audit-log?page=${target}`}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
