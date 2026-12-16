import { connection } from "next/server";
import Link from "next/link";
import { ReceiptText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Pagination } from "@/components/pagination";
import { requireStaff } from "@/lib/auth/session";
import { listInvoicedVisitIds, listInvoiceSummaries, type InvoiceSummaryRow } from "@/lib/db/billing";
import { listOwnerPetOptions, type OwnerPetOption } from "@/lib/db/patients";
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
import { CreateInvoiceButton, CreateManualInvoiceButton, KasirToolbar } from "./forms";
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

const VISIT_DATE_FORMAT = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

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
    tab?: string;
  }>;
}) {
  await connection();
  const staff = await requireStaff();
  const params = await searchParams;
  const isCashier = CASHIER_ROLES.includes(staff.role);

  const rawQuery = (params.q ?? "").trim();
  const search = sanitizeSearch(rawQuery);
  const searching = search !== "";
  const { period, value, range } = resolveFilter(params);
  const label = periodLabel(period, value);

  const [queueRows, periodInvoices, unpaidInvoices, searchInvoices, ownerPets] =
    await Promise.all([
      listQueueRows(),
      listInvoiceSummaries({ range, limit: INVOICE_FETCH_LIMIT }),
      listInvoiceSummaries({ statuses: UNPAID_INVOICE_STATUSES, limit: INVOICE_FETCH_LIMIT }),
      searching
        ? listInvoiceSummaries({ search, limit: INVOICE_FETCH_LIMIT })
        : Promise.resolve([] as InvoiceSummaryRow[]),
      isCashier ? listOwnerPetOptions() : Promise.resolve([] as OwnerPetOption[]),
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
  const { period: periodGroup } = splitInvoiceRows(
    uniqueInvoices([...periodInvoices, ...unpaidInvoices]),
    range,
  );

  const totalTagihan = periodRows.reduce((sum, invoice) => sum + invoice.total, 0);
  const sudahDibayar = periodRows.reduce((sum, invoice) => sum + invoice.paid_amount, 0);
  const belumDibayar = unpaidInvoices.reduce(
    (sum, invoice) => sum + remainingAmount(invoice),
    0,
  );

  const unpaidRows = sortForCashier(
    uniqueInvoices(unpaidInvoices).filter((invoice) => invoice.status !== "void"),
  );
  const isToday = period === "day" && value === todayWib();
  const tabs = [
    { key: "tagih", label: "Perlu ditagih", count: visits.length, alert: visits.length > 0 },
    { key: "periode", label: isToday ? "Hari ini" : label, count: periodGroup.length, alert: false },
    { key: "belum", label: "Belum lunas", count: unpaidRows.length, alert: unpaidRows.length > 0 },
  ] as const;
  type TabKey = (typeof tabs)[number]["key"];
  // Tab default: yang pertama berisi pekerjaan, supaya kasir tidak membuka tab kosong.
  const tab: TabKey = tabs.some((entry) => entry.key === params.tab)
    ? (params.tab as TabKey)
    : (tabs.find((entry) => entry.count > 0)?.key ?? "periode");

  const sortedSearch = searching ? sortForCashier(uniqueInvoices(searchInvoices)) : null;
  const mainInvoices =
    sortedSearch ?? (tab === "belum" ? unpaidRows : tab === "periode" ? sortForCashier(periodGroup) : []);
  const totalPages = Math.max(1, Math.ceil(mainInvoices.length / PAGE_SIZE));
  const page = parsePage(params.page, totalPages);
  const pageInvoices = mainInvoices.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const showVisits = searching || tab === "tagih";
  const rowCount = (showVisits ? visits.length : 0) + mainInvoices.length;
  const sisaTampil = mainInvoices.reduce((sum, invoice) => sum + remainingAmount(invoice), 0);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-semibold">Kasir</h1>
          <p className="text-muted-foreground mt-1">
            Invoice kunjungan dan penjualan langsung.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isCashier && <CreateManualInvoiceButton pets={ownerPets} />}
          <KasirToolbar period={period} value={value} query={rawQuery} />
        </div>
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

      <Card className="gap-0 overflow-hidden py-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
          <div>
            <h2 className="font-heading flex items-center gap-2 text-base font-semibold">
              <ReceiptText className="size-4" />
              {searching ? `Hasil pencarian “${rawQuery}”` : "Tagihan"}
            </h2>
            <p className="text-muted-foreground text-sm">
              {searching ? "Seluruh arsip, filter periode diabaikan." : label}
            </p>
          </div>
          {searching && (
            <Button asChild size="sm" variant="outline">
              <Link href={kasirHref({ period, value })}>Bersihkan pencarian</Link>
            </Button>
          )}
        </div>

        {!searching && (
          <nav aria-label="Kelompok tagihan" className="px-5 pt-4 pb-4">
            <div className="bg-muted flex flex-wrap gap-1 rounded-xl p-1">
              {tabs.map((entry) => {
                const active = entry.key === tab;
                return (
                  <Link
                    key={entry.key}
                    href={kasirHref({ period, value, tab: entry.key })}
                    scroll={false}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold whitespace-nowrap transition-colors",
                      active
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {entry.label}
                    <span
                      className={cn(
                        "rounded-full px-2 py-px text-xs tabular-nums",
                        active && entry.alert
                          ? "bg-destructive text-white"
                          : "bg-border text-foreground/70",
                      )}
                    >
                      {entry.count}
                    </span>
                  </Link>
                );
              })}
            </div>
          </nav>
        )}

        {rowCount === 0 ? (
          <div className="text-muted-foreground border-t px-5 py-12 text-center text-sm">
            {searching
              ? `Tidak ada invoice atau kunjungan yang cocok dengan “${rawQuery}”.`
              : tab === "tagih"
                ? "Tidak ada kunjungan yang menunggu invoice."
                : tab === "belum"
                  ? "Semua tagihan sudah lunas."
                  : `Belum ada invoice pada ${isToday ? "hari ini" : label}.`}
          </div>
        ) : (
          <>
            {/* Mobile: kartu per tagihan; tabel 5 kolom tidak muat di HP. */}
            <ul className="divide-y border-t lg:hidden">
              {showVisits &&
                visits.map((visit) => (
                  <VisitCard key={visit.id} visit={visit} canCreate={isCashier} />
                ))}
              {pageInvoices.map((invoice) => (
                <InvoiceCard key={invoice.id} invoice={invoice} />
              ))}
            </ul>

            <div
              className="hidden overflow-x-auto lg:block"
              tabIndex={0}
              role="region"
              aria-label="Daftar tagihan"
            >
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="bg-muted/60 text-muted-foreground border-y text-left text-xs tracking-wide uppercase">
                  <th className="px-5 py-2.5 font-semibold">Pasien</th>
                  <th className="px-3 py-2.5 font-semibold">Invoice</th>
                  <th className="px-3 py-2.5 font-semibold">Pembayaran</th>
                  <th className="px-3 py-2.5 font-semibold">Status</th>
                  <th className="px-5 py-2.5"><span className="sr-only">Aksi</span></th>
                </tr>
              </thead>
              <tbody>
                {showVisits &&
                  visits.map((visit) => (
                    <VisitRow key={visit.id} visit={visit} canCreate={isCashier} />
                  ))}
                {pageInvoices.map((invoice) => (
                  <InvoiceRow key={invoice.id} invoice={invoice} />
                ))}
              </tbody>
            </table>
            </div>
          </>
        )}

        {mainInvoices.length > 0 && (
          <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 border-t px-5 py-3 text-sm">
            <span>{mainInvoices.length} invoice</span>
            <span>
              Total sisa{" "}
              <b className="text-foreground tabular-nums">{formatRupiah(sisaTampil)}</b>
            </span>
          </div>
        )}

        <div className="px-5 empty:hidden">
          <Pagination
            page={page}
            totalPages={totalPages}
            totalItems={mainInvoices.length}
            pageSize={PAGE_SIZE}
            hrefForPage={(target) =>
              kasirHref({ q: rawQuery, period, value, page: target, tab: searching ? undefined : tab })
            }
          />
        </div>
      </Card>
    </div>
  );
}

const SHORT_DATE = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

function PatientLine({ pet, client, phone }: { pet: string | null; client: string | null; phone: string | null }) {
  return (
    <div className="flex items-center gap-3">
      <span
        aria-hidden="true"
        className="bg-pastel-peach grid size-9 shrink-0 place-items-center rounded-full text-sm font-bold text-[oklch(0.5_0.1_55)]"
      >
        {(pet ?? client ?? "?").trim().charAt(0).toUpperCase()}
      </span>
      <div className="min-w-0">
        <p className="truncate font-semibold capitalize">{pet ?? "Tanpa hewan"}</p>
        <p className="text-muted-foreground truncate text-xs">
          {client}
          {phone ? <> · <span className="tabular-nums">{phone}</span></> : null}
        </p>
      </div>
    </div>
  );
}

function PatientCell({ pet, client, phone }: { pet: string | null; client: string | null; phone: string | null }) {
  return (
    <td className="px-5 py-3.5">
      <PatientLine pet={pet} client={client} phone={phone} />
    </td>
  );
}

/** Baris invoice di daftar kasir. */
function InvoiceRow({ invoice }: { invoice: InvoiceSummaryRow }) {
  const sisa = remainingAmount(invoice);
  const paidPct = invoice.total > 0 ? Math.min(100, (invoice.paid_amount / invoice.total) * 100) : 100;
  const lunas = invoice.status === "paid";
  return (
    <tr className="hover:bg-muted/30 border-b last:border-b-0">
      <PatientCell pet={invoice.pet_name} client={invoice.client_name} phone={invoice.client_phone} />
      <td className="px-3 py-3.5">
        <p className="font-semibold tabular-nums">{invoice.number}</p>
        <p className="text-muted-foreground text-xs">
          {SHORT_DATE.format(new Date(invoice.created_at))} ·{" "}
          {invoice.queue_number
            ? `Antrean ${String(invoice.queue_number).padStart(2, "0")}`
            : invoice.visit_id
              ? "Tanpa antrean"
              : "Invoice manual"}
        </p>
      </td>
      <td className="px-3 py-3.5">
        <p className="whitespace-nowrap">
          <span className="font-heading font-semibold tabular-nums">
            {formatRupiah(lunas ? invoice.total : sisa)}
          </span>{" "}
          <span className="text-muted-foreground text-xs">
            {lunas
              ? "lunas"
              : invoice.paid_amount > 0
                ? `sisa dari ${formatRupiah(invoice.total)}`
                : "belum dibayar"}
          </span>
        </p>
        <div className="bg-muted mt-1.5 h-1.5 w-36 overflow-hidden rounded-full" aria-hidden="true">
          <div className="bg-success h-full rounded-full" style={{ width: `${paidPct}%` }} />
        </div>
      </td>
      <td className="px-3 py-3.5">
        <InvoiceStatusBadge status={invoice.status} />
      </td>
      <td className="px-5 py-3.5 text-right">
        <Button asChild size="sm" variant={lunas ? "outline" : "default"}>
          <Link href={`/admin/kasir/${invoice.id}`}>{lunas ? "Lihat" : "Bayar"}</Link>
        </Button>
      </td>
    </tr>
  );
}

/** Baris kunjungan siap ditagih: tanpa nominal, aksinya membuat invoice. */
function VisitRow({ visit, canCreate }: { visit: QueueRow; canCreate: boolean }) {
  return (
    <tr className={cn("hover:bg-muted/30 border-b last:border-b-0", visit.priority && "bg-danger/5")}>
      <PatientCell pet={visit.pet_name} client={visit.client_name} phone={visit.client_phone} />
      <td className="px-3 py-3.5">
        <p className="font-semibold tabular-nums">
          Antrean {String(visit.queue_number).padStart(2, "0")}
        </p>
        <p className="text-muted-foreground text-xs tabular-nums">
          {VISIT_DATE_FORMAT.format(new Date(`${visit.queue_date}T00:00:00Z`))} ·{" "}
          {VISIT_STATUS_LABEL[visit.status as VisitStatus] ?? visit.status}
        </p>
      </td>
      <td className="text-muted-foreground px-3 py-3.5 text-xs">Belum ada invoice</td>
      <td className="px-3 py-3.5">
        <Badge
          variant="outline"
          className="border-warning/40 bg-warning/10 whitespace-nowrap text-warning"
        >
          Siap ditagih
        </Badge>
      </td>
      <td className="px-5 py-3.5 text-right">
        {canCreate ? (
          <CreateInvoiceButton visitId={visit.id} />
        ) : (
          <span className="text-muted-foreground text-xs">Dibuat kasir</span>
        )}
      </td>
    </tr>
  );
}

/** Kartu invoice untuk HP — ringkasan dari InvoiceRow. */
function InvoiceCard({ invoice }: { invoice: InvoiceSummaryRow }) {
  const sisa = remainingAmount(invoice);
  const paidPct = invoice.total > 0 ? Math.min(100, (invoice.paid_amount / invoice.total) * 100) : 100;
  const lunas = invoice.status === "paid";
  return (
    <li className="space-y-3 px-5 py-4">
      <PatientLine pet={invoice.pet_name} client={invoice.client_name} phone={invoice.client_phone} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold tabular-nums">{invoice.number}</p>
          <p className="text-muted-foreground text-xs">
            {SHORT_DATE.format(new Date(invoice.created_at))} ·{" "}
            {invoice.queue_number
              ? `Antrean ${String(invoice.queue_number).padStart(2, "0")}`
              : invoice.visit_id
                ? "Tanpa antrean"
                : "Invoice manual"}
          </p>
        </div>
        <InvoiceStatusBadge status={invoice.status} />
      </div>
      <div>
        <p className="text-sm whitespace-nowrap">
          <span className="font-heading font-semibold tabular-nums">
            {formatRupiah(lunas ? invoice.total : sisa)}
          </span>{" "}
          <span className="text-muted-foreground text-xs">
            {lunas
              ? "lunas"
              : invoice.paid_amount > 0
                ? `sisa dari ${formatRupiah(invoice.total)}`
                : "belum dibayar"}
          </span>
        </p>
        <div className="bg-muted mt-1.5 h-1.5 overflow-hidden rounded-full" aria-hidden="true">
          <div className="bg-success h-full rounded-full" style={{ width: `${paidPct}%` }} />
        </div>
      </div>
      <Button asChild size="sm" variant={lunas ? "outline" : "default"} className="w-full">
        <Link href={`/admin/kasir/${invoice.id}`}>{lunas ? "Lihat" : "Bayar"}</Link>
      </Button>
    </li>
  );
}

/** Kartu kunjungan siap ditagih untuk HP — ringkasan dari VisitRow. */
function VisitCard({ visit, canCreate }: { visit: QueueRow; canCreate: boolean }) {
  return (
    <li className={cn("space-y-3 px-5 py-4", visit.priority && "bg-danger/5")}>
      <PatientLine pet={visit.pet_name} client={visit.client_name} phone={visit.client_phone} />
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold tabular-nums">
            Antrean {String(visit.queue_number).padStart(2, "0")}
          </p>
          <p className="text-muted-foreground text-xs tabular-nums">
            {VISIT_DATE_FORMAT.format(new Date(`${visit.queue_date}T00:00:00Z`))} ·{" "}
            {VISIT_STATUS_LABEL[visit.status as VisitStatus] ?? visit.status}
          </p>
        </div>
        <Badge
          variant="outline"
          className="border-warning/40 bg-warning/10 whitespace-nowrap text-warning"
        >
          Siap ditagih
        </Badge>
      </div>
      <div className="flex justify-end">
        {canCreate ? (
          <CreateInvoiceButton visitId={visit.id} />
        ) : (
          <span className="text-muted-foreground text-xs">Dibuat kasir</span>
        )}
      </div>
    </li>
  );
}
