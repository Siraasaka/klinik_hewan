import Link from "next/link";
import {
  ArrowRight,
  CalendarCheck,
  ClipboardPlus,
  PawPrint,
  Receipt,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const FEATURES = [
  {
    icon: CalendarCheck,
    title: "Booking & antrean",
    description:
      "Jadwal dokter, check-in, nomor antrean, dan jalur darurat dalam satu alur.",
  },
  {
    icon: ClipboardPlus,
    title: "Rekam medis & resep",
    description:
      "SOAP append-only, peringatan alergi, dan kalkulator dosis yang wajib disetujui dokter.",
  },
  {
    icon: Receipt,
    title: "Kasir & stok",
    description:
      "Invoice otomatis, pembayaran tunai/transfer/QRIS, dan stok yang hanya berubah lewat ledger.",
  },
];

export default function Home() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-6">
        <Link href="/" className="flex items-center gap-2">
          <span className="bg-primary text-primary-foreground grid size-8 place-items-center rounded-lg">
            <PawPrint className="size-4" />
          </span>
          <span className="font-heading font-semibold">Klinik Hewan</span>
        </Link>
        <nav className="flex items-center gap-1">
          <Button variant="ghost" size="sm" asChild>
            <Link href="/portal">Portal klien</Link>
          </Button>
          <Button size="sm" asChild>
            <Link href="/masuk">Masuk</Link>
          </Button>
        </nav>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-6 py-16">
        <div className="max-w-2xl">
          <p className="text-primary text-xs font-semibold tracking-widest uppercase">
            Sistem klinik terpadu
          </p>
          <h1 className="font-heading mt-3 text-4xl leading-tight font-semibold text-balance sm:text-5xl">
            Satu alur dari booking sampai struk.
          </h1>
          <p className="text-muted-foreground mt-4 max-w-xl text-pretty">
            Antrean, rekam medis, resep, stok, dan pembayaran berhenti berpindah
            meja. Dibangun untuk klinik hewan yang ingin bekerja tanpa kertas.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link href="/masuk">
                Masuk dashboard
                <ArrowRight className="size-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link href="/portal">Lihat portal klien</Link>
            </Button>
          </div>
        </div>

        <div className="mt-16 grid gap-4 sm:grid-cols-3">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <Card key={feature.title}>
                <CardHeader>
                  <span className="bg-accent text-accent-foreground mb-2 grid size-9 place-items-center rounded-lg">
                    <Icon className="size-4" />
                  </span>
                  <CardTitle className="text-base">{feature.title}</CardTitle>
                  <CardDescription>{feature.description}</CardDescription>
                </CardHeader>
                <CardContent />
              </Card>
            );
          })}
        </div>
      </main>

      <footer className="border-t">
        <div className="text-muted-foreground mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-6 py-5 text-xs">
          <span>Klinik Hewan · fondasi M0</span>
          <span>Data contoh sampai database tersambung</span>
        </div>
      </footer>
    </div>
  );
}
