import Link from "next/link";
import { BackLink } from "@/components/back-link";
import { ArrowLeft, PawPrint } from "lucide-react";

// Kerangka booking: header tetap terlihat supaya tidak ada lompatan layout
// saat jadwal dokter masih dimuat.
export default function BookingLoading() {
  return (
    <div className="flex min-h-dvh flex-col" role="status" aria-label="Memuat jadwal">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 md:px-6">
        <Link href="/" className="flex items-center gap-2">
          <span className="bg-primary text-primary-foreground grid size-8 place-items-center rounded-lg">
            <PawPrint className="size-4" />
          </span>
          <span className="font-heading font-semibold">Klinik Hewan</span>
        </Link>
        <BackLink href="/" className="text-muted-foreground flex items-center gap-1.5 text-sm">
          <ArrowLeft className="size-4" />
          Kembali
        </BackLink>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 md:px-6 md:py-10">
        <div className="bg-muted h-8 w-56 animate-pulse rounded" />
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="space-y-6">
            <div className="bg-card h-40 animate-pulse rounded-xl ring-1 ring-foreground/10" />
            <div className="bg-card h-56 animate-pulse rounded-xl ring-1 ring-foreground/10" />
          </div>
          <div className="bg-card h-48 animate-pulse rounded-xl ring-1 ring-foreground/10" />
        </div>
        <span className="sr-only">Memuat…</span>
      </main>
    </div>
  );
}
