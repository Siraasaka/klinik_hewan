import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  Cat,
  Dog,
  Receipt,
  Syringe,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatRupiah } from "@/lib/domain/money";

const PETS = [
  { name: "Milo", species: "Kucing", detail: "4,2 kg · Oren", icon: Cat },
  { name: "Luna", species: "Kucing", detail: "3,6 kg · Putih", icon: Cat },
  { name: "Rocky", species: "Anjing", detail: "28,5 kg · Golden", icon: Dog },
];

export const instant = false;

export default function PortalHomePage() {
  return (
    <div className="space-y-5">
      <section>
        <p className="text-muted-foreground text-sm">Halo,</p>
        <h1 className="font-heading text-xl font-semibold">Budi Santoso</h1>
      </section>

      <Card className="bg-primary text-primary-foreground border-transparent">
        <CardContent className="space-y-3">
          <div className="flex items-center gap-2 text-xs opacity-90">
            <CalendarClock className="size-4" />
            Kunjungan berikutnya
          </div>
          <div>
            <p className="font-heading text-lg font-semibold">Milo · Periksa umum</p>
            <p className="text-sm opacity-90">Sabtu, 21 Nov · 10.00 · drh. Sari</p>
          </div>
          <Button variant="secondary" size="sm" className="text-foreground" asChild>
            <Link href="/portal/booking">
              Lihat detail
              <ArrowRight className="size-4" />
            </Link>
          </Button>
        </CardContent>
      </Card>

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="font-heading text-sm font-semibold">Hewan saya</h2>
          <Link href="/portal/riwayat" className="text-primary text-xs font-medium">
            Riwayat
          </Link>
        </div>
        <div className="grid gap-2">
          {PETS.map((pet) => {
            const Icon = pet.icon;
            return (
              <div
                key={pet.name}
                className="bg-card flex items-center gap-3 rounded-xl border p-3"
              >
                <span className="bg-accent text-accent-foreground grid size-10 place-items-center rounded-lg">
                  <Icon className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{pet.name}</p>
                  <p className="text-muted-foreground text-xs">
                    {pet.species} · {pet.detail}
                  </p>
                </div>
                <ArrowRight className="text-muted-foreground size-4" />
              </div>
            );
          })}
        </div>
      </section>

      <section className="grid gap-2 sm:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Syringe className="text-warning size-4" />
              Vaksin jatuh tempo
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm font-medium">Milo · F4</p>
            <p className="text-muted-foreground text-xs">Jadwal: 2 Des 2026</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Receipt className="text-warning size-4" />
              Tagihan terbuka
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="tabular text-sm font-medium">{formatRupiah(215000)}</p>
            <p className="text-muted-foreground text-xs">INV-2026-0042</p>
          </CardContent>
        </Card>
      </section>

      <div className="grid grid-cols-2 gap-2">
        <Button asChild>
          <Link href="/portal/booking">Booking baru</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/portal/tagihan">Bayar tagihan</Link>
        </Button>
      </div>

      <p className="text-muted-foreground pt-2 text-center text-[11px]">
        Data contoh · belum tersambung ke database
      </p>
    </div>
  );
}
