import { connection } from "next/server";
import Link from "next/link";
import { ReceiptText, Search, ShieldAlert, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireStaff } from "@/lib/auth/session";
import { listInvoiceSummaries, type InvoiceSummaryRow } from "@/lib/db/billing";
import { listQueueRows } from "@/lib/db/queue";
import { INVOICE_STATUS_LABEL, remainingAmount, type InvoiceStatus } from "@/lib/domain/billing";
import { formatRupiah } from "@/lib/domain/money";
import { todayWib, weekdayOfDate } from "@/lib/domain/scheduling";
import { VISIT_STATUS_LABEL, type VisitStatus } from "@/lib/domain/visit-status";
import type { StaffRole } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { CreateInvoiceButton } from "./forms";

export const instant = false;

const CASHIER_ROLES: readonly StaffRole[] = ["admin", "receptionist"];
const BILLABLE_STATUSES: readonly string[] = ["in_exam", "treatment", "awaiting_payment"];

function NoAccessNotice() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <h1 className="font-heading text-2xl font-semibold">Kasir</h1>
      <Card className="border-warning/40 bg-warning/5">
        <CardContent className="space-y-2 py-10 text-center">
          <ShieldAlert className="mx-auto size-10 text-warning" aria-hidden="true" />
          <p className="font-medium">Akses terbatas</p>
          <p className="text-muted-foreground text-sm">
            Kasir hanya dapat dibuka oleh resepsionis, owner, dan admin.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function InvoiceStatusBadge({ status }: { status: string }) {
  const key = (status in INVOICE_STATUS_LABEL ? status : "draft") as InvoiceStatus;
  return (
    <Badge
      variant="outline"
      className={cn(
        "whitespace-nowrap",
        key === "paid" && "border-success/40 bg-success/10 text-success",
        key === "partial" && "border-warning/40 bg-warning/10 text-warning",
        key === "issued" && "border-info/40 bg-info/10 text-info",
        key === "void" && "border-destructive/40 bg-destructive/10 text-destructive",
      )}
    >
      {INVOICE_STATUS_LABEL[key]}
    </Badge>
  );
}

function safeDate(value: string | undefined): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return todayWib();
  try {
    weekdayOfDate(value);
    return value;
  } catch {
    return todayWib();
  }
}

function SummaryCard({
  title,
  value,
  hint,
}: {
  title: string;
  value: string;
  hint?: string;
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardDescription>{title}</CardDescription>
        <CardTitle className="font-heading text-2xl tabular-nums">{value}</CardTitle>
      </CardHeader>
      {hint && (
        <CardContent>
          <p className="text-muted-foreground text-xs">{hint}</p>
        </CardContent>
      )}
    </Card>
  );
}

function InvoiceTable({
  invoices,
  empty,
}: {
  invoices: InvoiceSummaryRow[];
  empty: string;
}) {
  if (invoices.length === 0) {
    return <p className="text-muted-foreground py-6 text-center text-sm">{empty}</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-muted-foreground border-b text-left">
            <th className="pb-2 pr-4">Invoice</th>
            <th className="pb-2 pr-4">Hewan & Klien</th>
            <th className="pb-2 pr-4 text-right">Total</th>
            <th className="pb-2 pr-4 text-right">Terbayar</th>
            <th className="pb-2 pr-4 text-right">Sisa</th>
            <th className="pb-2 pr-4">Status</th>
            <th className="pb-2 text-right">Aksi</th>
          </tr>
        </thead>
        <tbody>
          {invoices.map((invoice) => (
            <tr key={invoice.id} className="border-t">
              <td className="py-3 pr-4">
                <p className="font-medium tabular-nums">{invoice.number}</p>
                <p className="text-muted-foreground text-xs">
                  {invoice.queue_number ? `Antrean ${String(invoice.queue_number).padStart(2, "0")}` : "Tanpa antrean"}
                </p>
              </td>
              <td className="py-3 pr-4">
                <p className="font-medium">{invoice.pet_name ?? "—"}</p>
                <p className="text-muted-foreground text-xs">
                  {invoice.client_name} · <span className="tabular">{invoice.client_phone}</span>
                </p>
              </td>
              <td className="py-3 pr-4 text-right tabular-nums">{formatRupiah(invoice.total)}</td>
              <td className="py-3 pr-4 text-right tabular-nums">{formatRupiah(invoice.paid_amount)}</td>
              <td className="py-3 pr-4 text-right tabular-nums">
                {formatRupiah(remainingAmount(invoice))}
              </td>
              <td className="py-3 pr-4">
                <InvoiceStatusBadge status={invoice.status} />
              </td>
              <td className="py-3 text-right">
                <Button asChild size="sm" variant="outline">
                  <Link href={`/admin/kasir/${invoice.id}`}>Buka</Link>
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function KasirPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  await connection();
  const staff = await requireStaff();
  const params = await searchParams;
  const date = safeDate(params.date);

  if (!CASHIER_ROLES.includes(staff.role)) {
    return <NoAccessNotice />;
  }

  const [queueRows, todayInvoices, allInvoices] = await Promise.all([
    listQueueRows(date),
    listInvoiceSummaries(date),
    listInvoiceSummaries(),
  ]);

  const invoicedVisitIds = new Set(
    allInvoices.filter((invoice) => invoice.status !== "void" && invoice.visit_id).map((invoice) => invoice.visit_id),
  );

  const billable = queueRows.filter(
    (row) => BILLABLE_STATUSES.includes(row.status) && !invoicedVisitIds.has(row.id),
  );

  const outstanding = allInvoices.filter(
    (invoice) => invoice.status === "issued" || invoice.status === "partial",
  );

  const totalToday = todayInvoices
    .filter((invoice) => invoice.status !== "void")
    .reduce((sum, invoice) => sum + invoice.total, 0);
  const paidToday = todayInvoices
    .filter((invoice) => invoice.status !== "void")
    .reduce((sum, invoice) => sum + invoice.paid_amount, 0);
  const unpaidToday = todayInvoices
    .filter((invoice) => invoice.status !== "void")
    .reduce((sum, invoice) => sum + remainingAmount(invoice), 0);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-semibold">Kasir</h1>
          <p className="text-muted-foreground mt-1">
            Invoice dari kunjungan, pembayaran tunai/transfer/QRIS, dan struk 58/80/A5.
          </p>
        </div>

        <form className="flex items-end gap-2" action="/admin/kasir">
          <label className="space-y-1 text-xs">
            <span className="text-muted-foreground block font-medium">Tanggal</span>
            <input
              type="date"
              name="date"
              defaultValue={date}
              className="border-input h-8 rounded-lg border bg-transparent px-2.5 text-sm"
            />
          </label>
          <Button type="submit" size="sm" variant="outline">
            <Search className="size-3.5" />
            Tampilkan
          </Button>
        </form>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <SummaryCard title="Tagihan hari ini" value={formatRupiah(totalToday)} hint={`${todayInvoices.length} invoice`} />
        <SummaryCard title="Sudah dibayar" value={formatRupiah(paidToday)} />
        <SummaryCard title="Belum dibayar" value={formatRupiah(unpaidToday)} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Wallet className="size-4" />
            Kunjungan siap ditagih ({billable.length})
          </CardTitle>
          <CardDescription>
            Kunjungan berstatus diperiksa/tindakan/menunggu bayar yang belum punya invoice aktif.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {billable.length === 0 ? (
            <p className="text-muted-foreground py-6 text-center text-sm">
              Tidak ada kunjungan yang menunggu dibuatkan invoice pada tanggal ini.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-muted-foreground border-b text-left">
                    <th className="pb-2 pr-4">No</th>
                    <th className="pb-2 pr-4">Hewan & Klien</th>
                    <th className="pb-2 pr-4">Status</th>
                    <th className="pb-2 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {billable.map((row) => (
                    <tr key={row.id} className={cn("border-t", row.priority && "bg-danger/5")}>
                      <td className="py-3 pr-4 tabular-nums text-muted-foreground">
                        {String(row.queue_number).padStart(2, "0")}
                      </td>
                      <td className="py-3 pr-4">
                        <p className="font-medium">{row.pet_name}</p>
                        <p className="text-muted-foreground text-xs">
                          {row.client_name} · <span className="tabular">{row.client_phone}</span>
                        </p>
                      </td>
                      <td className="py-3 pr-4">
                        <span className="text-xs font-medium">
                          {VISIT_STATUS_LABEL[row.status as VisitStatus] ?? row.status}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <CreateInvoiceButton visitId={row.id} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ReceiptText className="size-4" />
            Invoice {new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`))}
          </CardTitle>
          <CardDescription>Invoice yang dibuat pada tanggal ini.</CardDescription>
        </CardHeader>
        <CardContent>
          <InvoiceTable invoices={todayInvoices} empty="Belum ada invoice pada tanggal ini." />
        </CardContent>
      </Card>


      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Wallet className="size-4" />
            Tagihan belum lunas ({outstanding.length})
          </CardTitle>
          <CardDescription>Masih ada sisa bayar, termasuk dari hari sebelumnya.</CardDescription>
        </CardHeader>
        <CardContent>
          <InvoiceTable invoices={outstanding} empty="Semua invoice sudah lunas atau dibatalkan." />
        </CardContent>
      </Card>
    </div>
  );
}
