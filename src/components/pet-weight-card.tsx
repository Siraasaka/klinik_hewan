import { ArrowDownRight, ArrowUpRight, PawPrint } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { PetWeightEntry } from "@/lib/db/pet-weights";
import { STAFF_ROLE_LABEL, type StaffRole } from "@/lib/nav";
import { WeightChart } from "./weight-chart";

const dateFmt = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});
const timeFmt = new Intl.DateTimeFormat("id-ID", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "Asia/Jakarta",
});

const kg = (value: number) =>
  value.toLocaleString("id-ID", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const clock = (value: string) => timeFmt.format(new Date(value)).replace(":", ".");
const roleLabel = (role: string | null) =>
  role ? (STAFF_ROLE_LABEL[role as StaffRole] ?? role) : null;

/**
 * Kartu riwayat berat badan: grafik + tabel (tanggal, waktu, berat, pencatat).
 * `compact` dipakai portal klien (layar sempit): jam menempel di bawah tanggal.
 */
export function PetWeightCard({
  entries,
  compact = false,
}: {
  entries: PetWeightEntry[];
  compact?: boolean;
}) {
  const ascending = [...entries].sort(
    (a, b) => new Date(a.measured_at).getTime() - new Date(b.measured_at).getTime(),
  );
  const latest = ascending[ascending.length - 1];

  if (!latest) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <PawPrint className="size-4" />
            Berat badan
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-muted-foreground rounded-lg border border-dashed p-6 text-center text-sm">
            Belum ada riwayat berat. Berat tercatat otomatis dari triase atau saat
            data hewan diubah.
          </div>
        </CardContent>
      </Card>
    );
  }

  const latestKg = Number(latest.weight_kg);
  const previous = ascending[ascending.length - 2];
  const delta =
    previous === undefined
      ? null
      : Math.round((latestKg - Number(previous.weight_kg)) * 100) / 100;
  const lowest = Math.min(...ascending.map((entry) => Number(entry.weight_kg)));
  const average =
    ascending.reduce((total, entry) => total + Number(entry.weight_kg), 0) /
    ascending.length;
  const points = ascending.map((entry) => ({
    at: entry.measured_at,
    kg: Number(entry.weight_kg),
    by: entry.recorded_by_name ?? "—",
  }));
  const rows = [...ascending].reverse();

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <PawPrint className="size-4" />
            Berat badan
          </CardTitle>
          <div className="mt-2 flex flex-wrap items-baseline gap-2">
            <span className="font-heading tabular text-3xl font-semibold">
              {kg(latestKg)}
            </span>
            <span className="text-muted-foreground text-sm">kg</span>
            {delta !== null && delta !== 0 && (
              <span className="bg-accent text-accent-foreground tabular inline-flex items-center gap-0.5 rounded-full px-2 py-1 text-xs font-semibold">
                {delta > 0 ? (
                  <ArrowUpRight className="size-3" />
                ) : (
                  <ArrowDownRight className="size-3" />
                )}
                {delta > 0 ? "+" : ""}
                {kg(delta)} kg
              </span>
            )}
          </div>
          <p className="text-muted-foreground mt-1 text-xs">
            {ascending.length} penimbangan · terakhir{" "}
            {dateFmt.format(new Date(latest.measured_at))}, {clock(latest.measured_at)}
          </p>
        </div>
        {!compact && (
          <div className="hidden gap-4 text-right sm:flex">
            <div>
              <p className="text-muted-foreground text-[11px]">Terendah</p>
              <p className="tabular mt-0.5 text-sm font-semibold">{kg(lowest)} kg</p>
            </div>
            <div>
              <p className="text-muted-foreground text-[11px]">Rata-rata</p>
              <p className="tabular mt-0.5 text-sm font-semibold">{kg(average)} kg</p>
            </div>
          </div>
        )}
      </CardHeader>

      <CardContent className="space-y-3 px-0">
        <div className="px-4">
          <WeightChart
            points={points}
            label={`Grafik berat badan, ${kg(latestKg)} kg dari ${ascending.length} penimbangan`}
            className={compact ? "h-44" : "h-56"}
          />
          <p className="text-muted-foreground mt-1 text-xs">
            Setiap titik = satu penimbangan · arahkan untuk detail
          </p>
        </div>

        <div className="border-t">
          <div className="flex items-center justify-between gap-2 px-4 py-3">
            <p className="text-sm font-medium">Riwayat penimbangan</p>
            <p className="text-muted-foreground text-xs">{rows.length} catatan</p>
          </div>
          <Table className={compact ? "text-xs" : undefined}>
            <TableHeader>
              <TableRow>
                <TableHead className="px-4">Tanggal</TableHead>
                {!compact && (
                  <TableHead className="hidden px-4 sm:table-cell">Waktu</TableHead>
                )}
                <TableHead className="px-4">Berat</TableHead>
                <TableHead
                  className={compact ? "px-4 text-right" : "hidden px-4 text-right sm:table-cell"}
                >
                  {compact ? "Oleh" : "Diubah oleh"}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((entry, index) => (
                <TableRow key={entry.id}>
                  <TableCell className="tabular px-4 whitespace-nowrap">
                    {dateFmt.format(new Date(entry.measured_at))}
                    {!compact && index === 0 && (
                      <span className="bg-accent text-accent-foreground ml-2 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase">
                        Terkini
                      </span>
                    )}
                    {compact && (
                      <span className="text-muted-foreground tabular block text-[10.5px]">
                        {clock(entry.measured_at)} WIB
                      </span>
                    )}
                    {/* Di HP kolom Waktu & Diubah oleh disembunyikan; isinya pindah ke sini. */}
                    {!compact && (
                      <span className="text-muted-foreground tabular block text-[10.5px] sm:hidden">
                        {clock(entry.measured_at)} WIB ·{" "}
                        {entry.recorded_by_name ?? "—"}
                      </span>
                    )}
                  </TableCell>
                  {!compact && (
                    <TableCell className="tabular text-muted-foreground hidden px-4 whitespace-nowrap sm:table-cell">
                      {clock(entry.measured_at)}
                    </TableCell>
                  )}
                  <TableCell className="tabular px-4 font-semibold whitespace-nowrap">
                    {kg(Number(entry.weight_kg))} kg
                  </TableCell>
                  <TableCell className={compact ? "px-4" : "hidden px-4 sm:table-cell"}>
                    <div className="flex items-center justify-end gap-2">
                      <span className="truncate">
                        {entry.recorded_by_name ?? "—"}
                      </span>
                      {!compact && roleLabel(entry.recorded_by_role) && (
                        <span className="bg-secondary text-secondary-foreground hidden shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold sm:inline">
                          {roleLabel(entry.recorded_by_role)}
                        </span>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
