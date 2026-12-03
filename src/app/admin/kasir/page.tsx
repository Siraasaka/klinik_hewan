import { connection } from "next/server";
import Link from "next/link";
import { ReceiptText, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Pagination } from "@/components/pagination";
import { requireStaff } from "@/lib/auth/session";
import { listInvoicedVisitIds, listInvoiceSummaries, type InvoiceSummaryRow } from "@/lib/db/billing";
import { listQueueRows } from "@/lib/db/queue";
import {
  INVOICE_STATUS_LABEL,
  UNPAID_INVOICE_STATUSES,
  remainingAmount,
  sanitizeSearch,
  sortForCashier,
  splitInvoiceRows,
  type InvoiceStatus,
} from "@/lib/domain/billing";
import { formatRupiah } from "@/lib/domain/money";
import { PAGE_SIZE, parsePage } from "@/lib/domain/pagination";
import type { QueueRow } from "@/lib/domain/queue";
import {
  fitPeriodValue,
  periodRange,
  todayWib,
  type PeriodGranularity,
} from "@/lib/domain/scheduling";
import { VISIT_STATUS_LABEL, type VisitStatus } from "@/lib/domain/visit-status";
import type { StaffRole } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { CreateInvoiceButton, KasirToolbar } from "./forms";
import { kasirHref } from "./href";

export const instant = false;

const CASHIER_ROLES: readonly StaffRole[] = ["admin", "receptionist"];
const BILLABLE_STATUSES: readonly string[] = ["in_exam", "treatment", "awaiting_payment"];

/**
 * shortcut: 500 invoice per query. Pencarian lintas arsip dan tunggakan global
 * berbagi cap ini; bila klinik melewatinya, pindahkan daftar ke paginasi SQL.
 */
const INVOICE_FETCH_LIMIT = 500;

/** Label status untuk kasir: "Terbit"/"Draft" ditulis "Belum bayar" agar jelas. */
const KASIR_STATUS_LABEL: Partial<Record<InvoiceStatus, string>> = {
  draft: "Belum bayar",
  issued: "Belum bayar",
};

const UPDATED_AT_FORMAT = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

const VISIT_DATE_FORMAT = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function NoAccessNotice() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <h1 className="font-heading text-2xl font-semibold">Kasir</h1>
      <Card className="border-warning/40 bg-warning/5">
        <CardContent className="space-y-2 py-10 text-center">
          <ShieldAlert className="mx-auto size-10 text-warning" aria-hidden="true" />
          <p className="font-medium">Akses terbatas</p>
          <p className="text-muted-foreground text-sm">
            Kasir hanya dapat dibuka oleh resepsionis dan admin.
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
        (key === "issued" || key === "draft") && "border-info/40 bg-info/10 text-info",
        key === "void" && "border-destructive/40 bg-destructive/10 text-destructive",
      )}
    >
      {KASIR_STATUS_LABEL[key] ?? INVOICE_STATUS_LABEL[key]}
    </Badge>
  );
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

/** Baris pemisah kelompok di dalam satu tabel. */
function GroupRow({ label, colSpan }: { label: string; colSpan: number }) {
  return (
    <tr>
      <td
        colSpan={colSpan}
        className="bg-muted/40 text-muted-foreground border-t py-2 pr-4 text-xs font-semibold"
      >
        {label}
      </td>
    </tr>
  );
}

/** Parameter URL → filter yang selalu valid; nilai rusak jatuh ke hari ini. */
function resolveFilter(params: {
  period?: string;
  value?: string;
  date?: string;
}): { period: PeriodGranularity; value: string; range: { from: string; to: string } } {
  const period: PeriodGranularity =
    params.period === "month" || params.period === "year" ? params.period : "day";
  const fallback = fitPeriodValue(period, todayWib());
  const value = params.value ?? params.date ?? fallback;
  try {
    return { period, value, range: periodRange(period, value) };
  } catch {
    return { period, value: fallback, range: periodRange(period, fallback) };
  }
}

function periodLabel(period: PeriodGranularity, value: string): string {
  if (period === "month") {
    return new Intl.DateTimeFormat("id-ID", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(`${value}-01T00:00:00Z`));
  }
  if (period === "year") return value;
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}

/** Satu baris per id — satu invoice bisa muncul di beberapa query. */
function uniqueInvoices(rows: readonly InvoiceSummaryRow[]): InvoiceSummaryRow[] {
  const map = new Map<string, InvoiceSummaryRow>();
  for (const row of rows) map.set(row.id, row);
  return [...map.values()];
}

export default async function KasirPage({
  searchParams,
}: {
  searchParams: Promise<{
    period?: string;
    value?: string;
    date?: string;
    q?: string;
    page?: string;
  }>;
}) {
  await connection();
  const staff = await requireStaff();
  const params = await searchParams;

  if (!CASHIER_ROLES.includes(staff.role)) {
    return <NoAccessNotice />;
  }

  const rawQuery = (params.q ?? "").trim();
  const search = sanitizeSearch(rawQuery);
  const searching = search !== "";
  const { period, value, range } = resolveFilter(params);
  const label = periodLabel(period, value);

  const [queueRows, periodInvoices, unpaidInvoices, searchInvoices] = await Promise.all([
    listQueueRows(),
    listInvoiceSummaries({ range, limit: INVOICE_FETCH_LIMIT }),
    listInvoiceSummaries({ statuses: UNPAID_INVOICE_STATUSES, limit: INVOICE_FETCH_LIMIT }),
    searching
      ? listInvoiceSummaries({ search, limit: INVOICE_FETCH_LIMIT })
      : Promise.resolve([] as InvoiceSummaryRow[]),
  ]);
  const invoicedVisitIds = await listInvoicedVisitIds(queueRows.map((row) => row.id));

  const needle = search.toLowerCase();
  const match = (...fields: Array<string | number | null>) =>
    !searching ||
    fields.some((field) => String(field ?? "").toLowerCase().includes(needle));

  // Kunjungan siap ditagih tidak ikut filter periode: pekerjaan menunggu
  // dari hari sebelumnya jangan sampai tersembunyi.
  const visits = queueRows.filter(
    (row) =>
      BILLABLE_STATUSES.includes(row.status) &&
      !invoicedVisitIds.has(row.id) &&
      match(row.pet_name, row.client_name, row.client_phone, row.queue_number),
  );

  const periodRows = uniqueInvoices(periodInvoices).filter(
    (invoice) => invoice.status !== "void",
  );
  const { period: periodGroup, unpaid: unpaidGroup } = splitInvoiceRows(
    uniqueInvoices([...periodInvoices, ...unpaidInvoices]),
    range,
  );

  const totalTagihan = periodRows.reduce((sum, invoice) => sum + invoice.total, 0);
  const sudahDibayar = periodRows.reduce((sum, invoice) => sum + invoice.paid_amount, 0);
  const belumDibayar = unpaidInvoices.reduce(
    (sum, invoice) => sum + remainingAmount(invoice),
    0,
  );

  const sortedSearch = searching ? sortForCashier(uniqueInvoices(searchInvoices)) : null;
  const mainInvoices = sortedSearch ?? sortForCashier(periodGroup);
  const totalPages = Math.max(1, Math.ceil(mainInvoices.length / PAGE_SIZE));
  const page = parsePage(params.page, totalPages);
  const pageInvoices = mainInvoices.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const empty =
    visits.length === 0 &&
    mainInvoices.length === 0 &&
    (searching || unpaidGroup.length === 0);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-semibold">Kasir</h1>
          <p className="text-muted-foreground mt-1">
            Invoice dari kunjungan, pembayaran tunai/transfer/QRIS, dan struk 58/80/A5.
          </p>
        </div>

        <KasirToolbar period={period} value={value} query={rawQuery} />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <SummaryCard
          title={`Tagihan · ${label}`}
          value={formatRupiah(totalTagihan)}
          hint={`${periodRows.length} invoice dalam periode`}
        />
        <SummaryCard title="Sudah dibayar" value={formatRupiah(sudahDibayar)} hint={`dari periode ${label}`} />
        <SummaryCard
          title="Belum lunas · semua periode"
          value={formatRupiah(belumDibayar)}
          hint={`${unpaidInvoices.length} invoice`}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ReceiptText className="size-4" />
            {searching ? `Hasil pencarian “${rawQuery}”` : `Tagihan · ${label}`}
          </CardTitle>
          <CardDescription>
            {searching
              ? "Seluruh arsip — filter periode diabaikan selama pencarian."
              : "Kunjungan yang menunggu invoice selalu tampil penuh; tagihan belum lunas tetap muncul walau di luar periode ini."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {empty ? (
            <div className="space-y-3 py-6 text-center">
              <p className="text-muted-foreground text-sm">
                {searching
                  ? `Tidak ada invoice atau kunjungan yang cocok dengan “${rawQuery}”.`
                  : "Tidak ada kunjungan atau invoice pada periode ini."}
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {searching && (
                  <Button asChild size="sm" variant="outline">
                    <Link href={kasirHref({ period, value })}>Bersihkan pencarian</Link>
                  </Button>
                )}
                <Button asChild size="sm" variant="ghost">
                  <Link href="/admin/kasir">Reset filter</Link>
                </Button>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Daftar tagihan">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-muted-foreground border-b text-left">
                    <th className="pb-2 pr-4">Tagihan / Kunjungan</th>
                    <th className="pb-2 pr-4">Hewan &amp; Klien</th>
                    <th className="pb-2 pr-4 text-right">Total</th>
                    <th className="pb-2 pr-4 text-right">Sisa</th>
                    <th className="pb-2 pr-4">Status</th>
                    <th className="pb-2 pr-4">Terakhir diubah</th>
                    <th className="pb-2 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  <GroupRow label={`Kunjungan siap ditagih (${visits.length})`} colSpan={7} />
                  {visits.map((visit) => (
                    <VisitRow key={visit.id} visit={visit} />
                  ))}

                  {searching ? (
                    <>
                      <GroupRow
                        label={`Invoice cocok · seluruh arsip (${mainInvoices.length})`}
                        colSpan={7}
                      />
                      {pageInvoices.map((invoice) => (
                        <InvoiceRow key={invoice.id} invoice={invoice} />
                      ))}
                    </>
                  ) : (
                    <>
                      <GroupRow
                        label={`Invoice · ${label} (${periodGroup.length})`}
                        colSpan={7}
                      />
                      {pageInvoices.map((invoice) => (
                        <InvoiceRow key={invoice.id} invoice={invoice} />
                      ))}

                      {unpaidGroup.length > 0 && (
                        <>
                          <GroupRow
                            label={`Tunggakan · belum lunas di luar periode (${unpaidGroup.length})`}
                            colSpan={7}
                          />
                          {unpaidGroup.map((invoice) => (
                            <InvoiceRow key={invoice.id} invoice={invoice} />
                          ))}
                        </>
                      )}
                    </>
                  )}
                </tbody>
              </table>
            </div>
          )}

          <Pagination
            page={page}
            totalPages={totalPages}
            totalItems={mainInvoices.length}
            pageSize={PAGE_SIZE}
            hrefForPage={(target) => kasirHref({ q: rawQuery, period, value, page: target })}
          />
        </CardContent>
      </Card>
    </div>
  );
}

/** Baris invoice di daftar kasir. */
function InvoiceRow({ invoice }: { invoice: InvoiceSummaryRow }) {
  return (
    <tr className="border-t">
      <td className="py-3 pr-4">
        <p className="font-medium tabular-nums">{invoice.number}</p>
        <p className="text-muted-foreground text-xs">
          {invoice.queue_number
            ? `Antrean ${String(invoice.queue_number).padStart(2, "0")}`
            : "Tanpa antrean"}
        </p>
      </td>
      <td className="py-3 pr-4">
        <p className="font-medium">{invoice.pet_name ?? "—"}</p>
        <p className="text-muted-foreground text-xs">
          {invoice.client_name} · <span className="tabular">{invoice.client_phone}</span>
        </p>
      </td>
      <td className="py-3 pr-4 text-right tabular-nums">{formatRupiah(invoice.total)}</td>
      <td className="py-3 pr-4 text-right tabular-nums">
        {formatRupiah(remainingAmount(invoice))}
      </td>
      <td className="py-3 pr-4">
        <InvoiceStatusBadge status={invoice.status} />
      </td>
      <td className="text-muted-foreground py-3 pr-4 text-xs tabular-nums">
        {UPDATED_AT_FORMAT.format(new Date(invoice.updated_at))}
      </td>
      <td className="py-3 text-right">
        <Button asChild size="sm" variant="outline">
          <Link href={`/admin/kasir/${invoice.id}`}>Buka</Link>
        </Button>
      </td>
    </tr>
  );
}

/** Baris kunjungan siap ditagih: tanpa nominal, aksinya membuat invoice. */
function VisitRow({ visit }: { visit: QueueRow }) {
  return (
    <tr className={cn("border-t", visit.priority && "bg-danger/5")}>
      <td className="py-3 pr-4">
        <p className="font-medium tabular-nums">
          Antrean {String(visit.queue_number).padStart(2, "0")}
        </p>
        <p className="text-muted-foreground text-xs tabular-nums">
          {VISIT_DATE_FORMAT.format(new Date(`${visit.queue_date}T00:00:00Z`))}
        </p>
      </td>
      <td className="py-3 pr-4">
        <p className="font-medium">{visit.pet_name}</p>
        <p className="text-muted-foreground text-xs">
          {visit.client_name} · <span className="tabular">{visit.client_phone}</span>
        </p>
      </td>
      <td className="text-muted-foreground py-3 pr-4 text-right tabular-nums">—</td>
      <td className="text-muted-foreground py-3 pr-4 text-right tabular-nums">—</td>
      <td className="py-3 pr-4">
        <Badge
          variant="outline"
          className="border-warning/40 bg-warning/10 whitespace-nowrap text-warning"
        >
          Siap ditagih
        </Badge>
        <p className="text-muted-foreground mt-1 text-xs">
          {VISIT_STATUS_LABEL[visit.status as VisitStatus] ?? visit.status}
        </p>
      </td>
      <td className="text-muted-foreground py-3 pr-4 text-xs">—</td>
      <td className="py-3 text-right">
        <CreateInvoiceButton visitId={visit.id} />
      </td>
    </tr>
  );
}
