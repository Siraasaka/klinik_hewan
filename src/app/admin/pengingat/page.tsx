import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { requireStaff } from "@/lib/auth/session";
import { countOutbox, listOutbox, type OutboxRow } from "@/lib/db/notifications";
import { cn } from "@/lib/utils";
import { RequeueButton, RunNowButton } from "./buttons";

export const instant = false;

const STATUS: Record<OutboxRow["status"], { label: string; tone: string }> = {
  pending: { label: "Menunggu", tone: "bg-warning/10 text-warning" },
  processing: { label: "Dikirim", tone: "bg-info/10 text-info" },
  sent: { label: "Terkirim", tone: "bg-success/10 text-success" },
  failed: { label: "Gagal", tone: "bg-danger/10 text-danger" },
  dead: { label: "Berhenti", tone: "bg-muted text-muted-foreground" },
};

const TYPE: Record<string, string> = {
  visit: "Kunjungan",
  vaccination: "Vaksin",
  invoice: "Tagihan",
  drug: "Stok",
  booking: "Booking",
  boarding: "Rawat inap",
};

const time = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

export default async function PengingatPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await connection();
  const staff = await requireStaff();
  if (!["admin", "receptionist"].includes(staff.role)) redirect("/admin");

  const { status: raw } = await searchParams;
  const status = raw && raw in STATUS ? raw : null;
  const [rows, counts] = await Promise.all([listOutbox(status), countOutbox()]);
  const canRun = ["admin"].includes(staff.role);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <PageHeader title="Pengingat">{canRun && <RunNowButton />}</PageHeader>

      <nav aria-label="Filter status" className="flex flex-wrap gap-2">
        <Link
          href="/admin/pengingat"
          className={cn("rounded-full border px-3 py-1 text-sm", !status && "bg-foreground text-background")}
        >
          Semua
        </Link>
        {(Object.keys(STATUS) as OutboxRow["status"][]).map((key) => (
          <Link
            key={key}
            href={`/admin/pengingat?status=${key}`}
            className={cn(
              "rounded-full border px-3 py-1 text-sm",
              status === key && "bg-foreground text-background",
            )}
          >
            {STATUS[key].label} <span className="tabular opacity-70">{counts[key]}</span>
          </Link>
        ))}
      </nav>

      <Card className="py-0">
        {rows.length === 0 ? (
          <p className="text-muted-foreground px-6 py-12 text-center text-sm">Belum ada pesan.</p>
        ) : (
          <ul className="divide-y">
            {rows.map((row) => (
              <li
                key={row.id}
                className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={cn("rounded-full px-2 py-0.5 font-medium", STATUS[row.status].tone)}>
                      {STATUS[row.status].label}
                    </span>
                    <span className="text-muted-foreground">{TYPE[row.ref_type ?? ""] ?? "Pesan"}</span>
                    <span className="tabular text-muted-foreground">{row.to_phone}</span>
                  </div>
                  <p className="text-sm">{row.body}</p>
                  <p className="text-muted-foreground tabular text-xs">
                    {row.sent_at
                      ? `Terkirim ${time.format(new Date(row.sent_at))}`
                      : `Dijadwalkan ${time.format(new Date(row.scheduled_at))}`}
                    {row.attempts > 0 && ` · ${row.attempts}× dicoba`}
                  </p>
                  {row.last_error && row.status !== "sent" && (
                    <p className="text-danger text-xs">{row.last_error}</p>
                  )}
                </div>
                {(row.status === "failed" || row.status === "dead") && <RequeueButton id={row.id} />}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
