import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CircleCheck,
  PawPrint,
  Receipt,
  Syringe,
  TrendingUp,
  Users,
} from "lucide-react";
import { VisitStatusBadge } from "@/components/visit-status-badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatRupiah } from "@/lib/domain/money";
import type { VisitStatus } from "@/lib/domain/visit-status";

// Data contoh sampai Supabase tersambung. Sengaja ditandai di UI.
const QUEUE: Array<{
  queue: number;
  pet: string;
  species: string;
  owner: string;
  doctor: string;
  status: VisitStatus;
  time: string;
}> = [
  { queue: 1, pet: "Milo", species: "Kucing", owner: "Budi Santoso", doctor: "drh. Sari", status: "in_exam", time: "09:15" },
  { queue: 2, pet: "Rocky", species: "Anjing", owner: "Siti Rahmawati", doctor: "drh. Sari", status: "triaged", time: "09:40" },
  { queue: 3, pet: "Luna", species: "Kucing", owner: "Budi Santoso", doctor: "drh. Dimas", status: "checked_in", time: "10:00" },
  { queue: 4, pet: "Kiki", species: "Kelinci", owner: "Andi Wijaya", doctor: "drh. Dimas", status: "awaiting_payment", time: "10:20" },
];

const ATTENTION = [
  { icon: Syringe, title: "3 vaksin jatuh tempo minggu ini", detail: "Milo, Luna, Rocky", href: "/admin/vaksinasi" },
  { icon: AlertTriangle, title: "1 batch kedaluwarsa < 60 hari", detail: "Cetirizine · CTR-2405", href: "/admin/farmasi" },
  { icon: Receipt, title: "2 tagihan belum lunas", detail: "Total Rp 475.000", href: "/admin/kasir" },
];

const KPIS = [
  { label: "Antrean aktif", value: "4", hint: "2 menunggu dokter", icon: Users },
  { label: "Selesai hari ini", value: "12", hint: "rata-rata 24 menit", icon: CircleCheck },
  { label: "Pendapatan hari ini", value: formatRupiah(3_450_000), hint: "+18% vs kemarin", icon: TrendingUp },
  { label: "Kunjungan terjadwal", value: "9", hint: "3 belum konfirmasi", icon: CalendarClock },
];

export const instant = false;

export default function AdminDashboardPage() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-muted-foreground text-sm">Sabtu, 21 November 2026</p>
          <h2 className="font-heading mt-1 text-2xl font-semibold">
            Selamat pagi, tim Klinik Hewan
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <span className="border-warning/30 bg-warning/10 rounded-full border px-2.5 py-1 text-[11px] font-medium text-warning">
            Data contoh
          </span>
          <Button asChild>
            <Link href="/admin/antrean">
              Buka antrean
              <ArrowRight className="size-4" />
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {KPIS.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label}>
              <CardContent className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
                    {kpi.label}
                  </p>
                  <p className="tabular font-heading mt-2 text-2xl font-semibold">
                    {kpi.value}
                  </p>
                  <p className="text-muted-foreground mt-1 text-xs">{kpi.hint}</p>
                </div>
                <span className="bg-accent text-accent-foreground grid size-9 place-items-center rounded-lg">
                  <Icon className="size-4" />
                </span>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Antrean sekarang</CardTitle>
              <CardDescription>Pasien yang sedang di klinik</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/admin/antrean">Lihat semua</Link>
            </Button>
          </CardHeader>
          <CardContent className="px-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12 pl-6">No</TableHead>
                  <TableHead>Pasien</TableHead>
                  <TableHead className="hidden sm:table-cell">Pemilik</TableHead>
                  <TableHead className="hidden md:table-cell">Dokter</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="pr-6 text-right">Jam</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {QUEUE.map((row) => (
                  <TableRow key={row.queue}>
                    <TableCell className="tabular text-muted-foreground pl-6">
                      {String(row.queue).padStart(2, "0")}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span className="bg-secondary grid size-7 place-items-center rounded-full">
                          <PawPrint className="size-3.5" />
                        </span>
                        <div>
                          <p className="font-medium">{row.pet}</p>
                          <p className="text-muted-foreground text-xs">{row.species}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">{row.owner}</TableCell>
                    <TableCell className="text-muted-foreground hidden md:table-cell">
                      {row.doctor}
                    </TableCell>
                    <TableCell>
                      <VisitStatusBadge status={row.status} />
                    </TableCell>
                    <TableCell className="tabular text-muted-foreground pr-6 text-right">
                      {row.time}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Perlu perhatian</CardTitle>
            <CardDescription>Tindak lanjut hari ini</CardDescription>
          </CardHeader>
          <CardContent className="space-y-1">
            {ATTENTION.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.title}
                  href={item.href}
                  className="hover:bg-muted/60 -mx-2 flex items-start gap-3 rounded-lg px-2 py-3 transition-colors"
                >
                  <span className="bg-muted grid size-8 shrink-0 place-items-center rounded-lg">
                    <Icon className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{item.title}</span>
                    <span className="text-muted-foreground block text-xs">
                      {item.detail}
                    </span>
                  </span>
                  <ArrowRight className="text-muted-foreground mt-1 size-4 shrink-0" />
                </Link>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
