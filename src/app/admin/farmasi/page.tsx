import { FormSheet } from "@/components/form-sheet";
import { connection } from "next/server";
import {
  AlertTriangle,
  Boxes,
  CalendarClock,
  Pill,
  SlidersHorizontal,
  ShieldAlert,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";
import { requireStaff } from "@/lib/auth/session";
import {
  listBatches,
  listDrugOptions,
  listDrugStock,
  listExpiringBatches,
  listRecentMovements,
  type MovementRow,
} from "@/lib/db/inventory";
import {
  EXPIRY_LEVEL_LABEL,
  expiryLevel,
  stockLevel,
  STOCK_LEVEL_LABEL,
  type ExpiryLevel,
  type StockLevel,
} from "@/lib/domain/inventory";
import { todayWib } from "@/lib/domain/scheduling";
import type { StaffRole } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { AdjustStockForm, MinStockForm, ReceiveStockForm, SellPriceForm } from "./forms";

export const instant = false;

const PHARMACY_ROLES: readonly StaffRole[] = [
  "admin",
  "vet",
  "paramedic",
];

const MOVEMENT_TYPE_LABEL: Record<MovementRow["type"], string> = {
  in: "Masuk",
  out: "Keluar",
  return: "Retur",
  expired: "Kedaluwarsa",
  disposal: "Pemusnahan",
  adjustment: "Penyesuaian",
};

const DATE_FORMAT = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const DATETIME_FORMAT = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  dateStyle: "medium",
  timeStyle: "short",
});

function formatDate(value: string): string {
  return DATE_FORMAT.format(new Date(`${value}T00:00:00+07:00`));
}

function formatDateTime(value: string): string {
  return DATETIME_FORMAT.format(new Date(value));
}

function NoAccessNotice() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <h1 className="font-heading text-2xl font-semibold">Farmasi</h1>
      <Card className="border-warning/40 bg-warning/5">
        <CardContent className="space-y-2 py-10 text-center">
          <ShieldAlert
            className="mx-auto size-10 text-warning"
            aria-hidden="true"
          />
          <p className="font-medium">Akses terbatas</p>
          <p className="text-muted-foreground text-sm">
            Farmasi hanya dapat dibuka oleh dokter, paramedis, owner, dan admin.
          </p>
        </CardContent>
      </Card>
    </div>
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
        <CardTitle className="font-heading text-2xl tabular-nums">
          {value}
        </CardTitle>
      </CardHeader>
      {hint && (
        <CardContent>
          <p className="text-muted-foreground text-xs">{hint}</p>
        </CardContent>
      )}
    </Card>
  );
}

function StockBadge({ level }: { level: StockLevel }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "whitespace-nowrap",
        level === "out" &&
          "border-destructive/40 bg-destructive/10 text-destructive",
        level === "low" && "border-warning/40 bg-warning/10 text-warning",
        level === "ok" && "border-success/40 bg-success/10 text-success",
      )}
    >
      {STOCK_LEVEL_LABEL[level]}
    </Badge>
  );
}

function ExpiryBadge({ level }: { level: ExpiryLevel }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "whitespace-nowrap",
        level === "expired" &&
          "border-destructive/40 bg-destructive/10 text-destructive",
        level === "soon" && "border-warning/40 bg-warning/10 text-warning",
        level === "ok" && "border-muted-foreground/30 text-muted-foreground",
      )}
    >
      {EXPIRY_LEVEL_LABEL[level]}
    </Badge>
  );
}

function movementQuantity(row: MovementRow): string {
  const sign =
    row.type === "adjustment"
      ? (row.adjustment_sign ?? 1) === -1
        ? "−"
        : "+"
      : row.type === "in" || row.type === "return"
        ? "+"
        : "−";
  return `${sign}${row.quantity}`;
}

export default async function FarmasiPage() {
  await connection();
  const staff = await requireStaff();

  if (!PHARMACY_ROLES.includes(staff.role)) {
    return <NoAccessNotice />;
  }

  const today = todayWib();
  const [drugs, drugOptions, batches, expiring, movements] = await Promise.all([
    listDrugStock(),
    listDrugOptions(),
    listBatches(),
    listExpiringBatches(),
    listRecentMovements(),
  ]);

  const lowStock = drugs.filter(
    (drug) => stockLevel(drug.stock, drug.min_stock) !== "ok",
  );
  const expired = batches.filter(
    (batch) => expiryLevel(batch.expiry_date, today) === "expired",
  );

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <PageHeader
        title="Farmasi"
        description="Stok obat, batch, dan kedaluwarsa. Stok berubah lewat Terima stok atau Penyesuaian."
      >
        <FormSheet label="Batas minimum" variant="outline" icon={<SlidersHorizontal className="size-4" />}>
          <MinStockForm drugs={drugOptions} />
        </FormSheet>
        <FormSheet label="Harga jual" variant="outline" icon={<SlidersHorizontal className="size-4" />}>
          <SellPriceForm drugs={drugOptions} />
        </FormSheet>
        <FormSheet label="Penyesuaian" title="Penyesuaian stok" variant="outline" icon={<CalendarClock className="size-4" />}>
          <AdjustStockForm batches={batches} />
          {batches.length === 0 && (
            <p className="text-muted-foreground text-xs">Belum ada batch bersisa.</p>
          )}
        </FormSheet>
        <FormSheet label="Terima stok" icon={<Boxes className="size-4" />}>
          <ReceiveStockForm drugs={drugOptions} today={today} />
        </FormSheet>
      </PageHeader>

      <nav
        aria-label="Bagian halaman farmasi"
        className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0"
      >
        {[
          ["#stok", "Stok"],
          ["#batch", "Batch"],
          ["#riwayat", "Riwayat"],
        ].map(([href, label]) => (
          <a
            key={href}
            href={href}
            className="bg-card hover:border-primary hover:text-primary flex h-9 shrink-0 items-center rounded-full border px-4 text-sm"
          >
            {label}
          </a>
        ))}
      </nav>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard
          title="Obat aktif"
          value={String(drugs.length)}
          hint="Master obat yang bisa diresepkan"
        />
        <SummaryCard
          title="Stok rendah / habis"
          value={String(lowStock.length)}
          hint="Pada atau di bawah batas minimum"
        />
        <SummaryCard
          title="Hampir kedaluwarsa"
          value={String(expiring.length)}
          hint="Batch dengan sisa, ≤ 60 hari lagi"
        />
        <SummaryCard
          title="Sudah kedaluwarsa"
          value={String(expired.length)}
          hint="Batch bersisa yang tidak boleh dipakai"
        />
      </div>

      {(lowStock.length > 0 || expired.length > 0) && (
        <Card className="border-warning/40 bg-warning/5">
          <CardContent className="flex flex-col gap-2 py-4 text-sm sm:flex-row sm:items-start sm:gap-3">
            <AlertTriangle
              className="mt-0.5 size-4 shrink-0 text-warning"
              aria-hidden="true"
            />
            <div className="space-y-1">
              {lowStock.length > 0 && (
                <p>
                  <span className="font-medium">Perlu restock:</span>{" "}
                  {lowStock.map((drug) => drug.name).join(", ")}.
                </p>
              )}
              {expired.length > 0 && (
                <p>
                  <span className="font-medium">Batch kedaluwarsa:</span>{" "}
                  {expired.map((batch) => batch.drug_name).join(", ")}.
                  Keluarkan dari rak.
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      <Card id="stok" className="scroll-mt-28">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Pill className="size-4" />
            Stok per obat
          </CardTitle>
          <CardDescription>
            Total sisa batch yang belum kedaluwarsa. Angka ini hasil hitung
            ledger.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {drugs.length === 0 ? (
            <p className="text-muted-foreground py-6 text-center text-sm">
              Belum ada obat aktif di master.
            </p>
          ) : (
            <div tabIndex={0} className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-muted-foreground border-b text-left">
                    <th className="pb-2 pr-2 sm:pr-4">Obat</th>
                    <th className="pb-2 pr-2 text-right sm:pr-4">Stok</th>
                    <th className="pb-2 pr-2 text-right sm:pr-4">Minimum</th>
                    <th className="pb-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {drugs.map((drug) => {
                    const level = stockLevel(drug.stock, drug.min_stock);
                    return (
                      <tr key={drug.id} className="border-t">
                        <td className="py-3 pr-2 sm:pr-4">
                          <p className="font-medium">{drug.name}</p>
                          <p className="text-muted-foreground text-xs">
                            {[drug.form, drug.strength]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </td>
                        <td className="py-3 pr-2 text-right tabular-nums sm:pr-4">
                          {drug.stock} {drug.unit}
                        </td>
                        <td className="text-muted-foreground py-3 pr-2 text-right tabular-nums sm:pr-4">
                          {drug.min_stock}
                        </td>
                        <td className="py-3 text-right">
                          <StockBadge level={level} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card id="batch" className="scroll-mt-28">
        <CardHeader>
          <CardTitle className="text-base">Batch bersisa</CardTitle>
          <CardDescription>
            Urut tanggal kedaluwarsa. Batch kedaluwarsa tidak dihitung ke stok
            obat.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {batches.length === 0 ? (
            <p className="text-muted-foreground py-6 text-center text-sm">
              Belum ada batch dengan sisa stok.
            </p>
          ) : (
            <>
              { }
              <ul className="divide-y md:hidden">
                {batches.map((batch) => {
                  const level = expiryLevel(batch.expiry_date, today);
                  return (
                    <li key={batch.batch_id} className="space-y-1 py-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-medium">{batch.drug_name}</p>
                          <p className="text-muted-foreground text-xs tabular-nums">
                            {batch.batch_number ?? "-"}
                          </p>
                        </div>
                        <ExpiryBadge level={level} />
                      </div>
                      <p className="text-xs">
                        Kedaluwarsa{" "}
                        <span className="tabular-nums">
                          {formatDate(batch.expiry_date)}
                        </span>{" "}
                        · Sisa{" "}
                        <span className="tabular-nums">
                          {batch.remaining} {batch.unit}
                        </span>
                      </p>
                    </li>
                  );
                })}
              </ul>

              <div tabIndex={0} className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-muted-foreground border-b text-left">
                    <th className="pb-2 pr-4">Obat</th>
                    <th className="pb-2 pr-4">Batch</th>
                    <th className="pb-2 pr-4">Kedaluwarsa</th>
                    <th className="pb-2 pr-4 text-right">Sisa</th>
                    <th className="pb-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {batches.map((batch) => {
                    const level = expiryLevel(batch.expiry_date, today);
                    return (
                      <tr key={batch.batch_id} className="border-t">
                        <td className="py-3 pr-4 font-medium">
                          {batch.drug_name}
                        </td>
                        <td className="text-muted-foreground py-3 pr-4 tabular-nums">
                          {batch.batch_number ?? "-"}
                        </td>
                        <td className="py-3 pr-4 tabular-nums">
                          {formatDate(batch.expiry_date)}
                        </td>
                        <td className="py-3 pr-4 text-right tabular-nums">
                          {batch.remaining} {batch.unit}
                        </td>
                        <td className="py-3 text-right">
                          <ExpiryBadge level={level} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Card id="riwayat" className="scroll-mt-28">
        <CardHeader>
          <CardTitle className="text-base">Pergerakan terbaru</CardTitle>
          <CardDescription>
            Catatan stok masuk, keluar, dan penyesuaian terbaru.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {movements.length === 0 ? (
            <p className="text-muted-foreground py-6 text-center text-sm">
              Belum ada pergerakan stok.
            </p>
          ) : (
            <>
              <MovementList movements={movements.slice(0, 10)} />
              {movements.length > 10 && (
                <details className="group mt-2">
                  <summary className="text-primary flex h-10 cursor-pointer list-none items-center text-sm font-medium group-open:hidden">
                    Tampilkan semua ({movements.length})
                  </summary>
                  <MovementList movements={movements.slice(10)} />
                </details>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function MovementList({ movements }: { movements: MovementRow[] }) {
  return (
    <>
      <ul className="divide-y lg:hidden">
        {movements.map((movement) => (
          <li key={movement.id} className="space-y-1 py-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium">{movement.drug_name}</p>
                <p className="text-muted-foreground text-xs">
                  {movement.batch_number ?? "tanpa batch"}
                </p>
              </div>
              <p className="font-medium tabular-nums">
                {movementQuantity(movement)}
              </p>
            </div>
            <p className="text-xs">
              {MOVEMENT_TYPE_LABEL[movement.type]}
              {movement.reason ? ` · ${movement.reason}` : ""}
            </p>
            <p className="text-muted-foreground text-xs">
              {formatDateTime(movement.created_at)} ·{" "}
              {movement.actor_name ?? "-"}
            </p>
          </li>
        ))}
      </ul>

      <div tabIndex={0} className="hidden overflow-x-auto lg:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-muted-foreground border-b text-left">
              <th className="pb-2 pr-3">Waktu</th>
              <th className="pb-2 pr-3">Obat</th>
              <th className="pb-2 pr-3">Jenis</th>
              <th className="pb-2 pr-3 text-right">Qty</th>
              <th className="pb-2">Oleh</th>
            </tr>
          </thead>
          <tbody>
            {movements.map((movement) => (
              <tr key={movement.id} className="border-t align-top">
                <td className="text-muted-foreground py-2 pr-3 text-xs whitespace-nowrap">
                  {formatDateTime(movement.created_at)}
                </td>
                <td className="py-2 pr-3">
                  <p className="font-medium">{movement.drug_name}</p>
                  <p className="text-muted-foreground text-xs">
                    {movement.batch_number ?? "tanpa batch"}
                  </p>
                </td>
                <td className="py-2 pr-3">
                  <p>{MOVEMENT_TYPE_LABEL[movement.type]}</p>
                  {movement.reason && (
                    <p className="text-muted-foreground max-w-52 truncate text-xs">
                      {movement.reason}
                    </p>
                  )}
                </td>
                <td className="py-2 pr-3 text-right tabular-nums">
                  {movementQuantity(movement)}
                </td>
                <td className="text-muted-foreground py-2 text-xs">
                  {movement.actor_name ?? "-"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
