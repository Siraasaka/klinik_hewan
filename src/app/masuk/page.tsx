import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Fredoka } from "next/font/google";
import { ArrowLeft, CalendarCheck, Cat, Dog, Heart, PawPrint, Rabbit, Receipt, Syringe, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const cute = Fredoka({ subsets: ["latin"], weight: ["500", "600", "700"] });

// Kartu kecil yang melayang di sekitar maskot: contoh isi portal.
const CHIPS: Array<{ icon: LucideIcon; title: string; note: string; tone: string; className: string }> = [
  { icon: Syringe, title: "Kartu vaksin", note: "Milo · lengkap", tone: "bg-pastel-sky text-[oklch(0.5_0.12_240)]", className: "-top-[6%] -left-[42%] -rotate-6" },
  { icon: CalendarCheck, title: "Jadwal kontrol", note: "Senin, 10.00", tone: "bg-pastel-butter text-[oklch(0.5_0.11_80)]", className: "top-[42%] -right-[46%] rotate-3" },
  { icon: Receipt, title: "Tagihan", note: "Lunas", tone: "bg-pastel-rose text-[oklch(0.55_0.15_15)]", className: "-bottom-[14%] -left-[26%] rotate-2" },
];

const STICKERS: Array<{ icon: LucideIcon; className: string }> = [
  { icon: Dog, className: "-top-8 right-[2%] rotate-12 text-[oklch(0.55_0.12_55)]" },
  { icon: Rabbit, className: "-bottom-[6%] right-[4%] -rotate-6 text-[oklch(0.5_0.13_300)]" },
  { icon: Heart, className: "top-[40%] -left-[20%] rotate-6 text-[oklch(0.6_0.17_15)]" },
];
import { getSession, landingPath } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { LoginForm } from "./login-form";
import { BackLink } from "@/components/back-link";

export const metadata: Metadata = {
  title: "Masuk",
};

const DEMO_ACCOUNTS = [
  { role: "Owner", email: "owner@klinik.test" },
  { role: "Admin", email: "admin@klinik.test" },
  { role: "Dokter", email: "dokter@klinik.test" },
  { role: "Resepsionis", email: "resepsi@klinik.test" },
  { role: "Paramedis", email: "paramedis@klinik.test" },
  { role: "Klien", email: "klien@klinik.test" },
];

export const instant = false;

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  await connection();
  const session = await getSession();
  if (session) {
    const { next } = await searchParams;
    redirect(landingPath(session, next));
  }

  const configured = isSupabaseConfigured();

  return (
    <main className="grid min-h-dvh md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="relative flex flex-col justify-center px-6 py-20 sm:px-12">
        <BackLink
          href="/"
          aria-label="Kembali"
          title="Kembali"
          className="bg-card text-foreground/70 hover:text-primary absolute top-4 left-4 grid size-10 place-items-center rounded-xl ring-1 ring-foreground/10 transition-[translate,color] hover:-translate-x-0.5 sm:top-6 sm:left-6"
        >
          <ArrowLeft className="size-4" />
        </BackLink>
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-10 flex items-center gap-3">
            <Link href="/" className="inline-flex items-center gap-2">
              <span className="bg-primary text-primary-foreground grid size-9 place-items-center rounded-xl">
                <PawPrint className="size-5" />
              </span>
              <span className={cn(cute.className, "text-xl font-semibold")}>Klinik Hewan</span>
            </Link>
          </div>

          <h1 className={cn(cute.className, "text-4xl font-semibold")}>Halo, selamat datang</h1>
          <p className="text-muted-foreground mt-2 mb-8">
            Masuk untuk staf klinik dan klien.
          </p>

          <Suspense fallback={<div className="h-64" />}>
            <LoginForm configured={configured} />
          </Suspense>

          {!configured && process.env.NODE_ENV !== "production" && (
            <div className="text-muted-foreground mt-8 rounded-lg border p-4 text-xs">
              <p className="text-foreground font-medium">Akun seed (setelah DB tersambung)</p>
              <ul className="mt-2 space-y-1">
                {DEMO_ACCOUNTS.map((account) => (
                  <li key={account.email} className="flex justify-between gap-4">
                    <span>{account.role}</span>
                    <span className="tabular">{account.email}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2">
                Kata sandi semua akun: <span className="tabular">Klinik123!</span>
              </p>
            </div>
          )}
        </div>
      </div>

      <aside className="bg-pastel-mint relative m-3 hidden overflow-hidden rounded-[2.5rem] md:flex md:flex-col">
        <PawPrint aria-hidden className="text-primary absolute -right-10 -bottom-10 size-56 rotate-12 opacity-10" />
        <PawPrint aria-hidden className="text-primary absolute top-10 left-8 size-16 -rotate-12 opacity-10" />

        <div className="flex flex-1 items-center justify-center p-10">
          <div className="relative w-52 lg:w-64">
            {/* Maskot: kucing besar di dalam blob */}
            <div className="login-pop bg-card text-primary grid aspect-square place-items-center rounded-[42%_58%_55%_45%/50%_45%_55%_50%] shadow-[0_24px_60px_-24px_oklch(0.4_0.08_180/0.5)]">
              <Cat className="size-1/2" strokeWidth={1.6} />
            </div>
            {STICKERS.map(({ icon: Icon, className }, index) => (
              <span
                key={index}
                aria-hidden
                style={{ "--i": index + 1 } as React.CSSProperties}
                className={cn(
                  "login-pop bg-card absolute grid size-12 place-items-center rounded-2xl shadow-[0_10px_28px_-10px_oklch(0.4_0.05_180/0.4)]",
                  className,
                )}
              >
                <Icon className="size-6" />
              </span>
            ))}
            {CHIPS.map(({ icon: Icon, title, note, tone, className }, index) => (
              <div
                key={title}
                aria-hidden
                style={{ "--i": index + 4 } as React.CSSProperties}
                className={cn(
                  "login-pop bg-card absolute flex items-center gap-2.5 rounded-2xl py-2 pr-4 pl-2 whitespace-nowrap shadow-[0_12px_30px_-12px_oklch(0.4_0.05_180/0.45)]",
                  className,
                )}
              >
                <span className={cn("grid size-9 place-items-center rounded-xl", tone)}>
                  <Icon className="size-4.5" />
                </span>
                <span className="leading-tight">
                  <span className="block text-sm font-semibold">{title}</span>
                  <span className="text-muted-foreground block text-xs">{note}</span>
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="relative p-10 pt-0 lg:p-12 lg:pt-0">
          <p className={cn(cute.className, "max-w-sm text-3xl leading-tight font-semibold text-balance")}>
            Riwayat periksa, kartu vaksin, dan tagihan hewanmu di satu tempat.
          </p>
        </div>
      </aside>
    </main>
  );
}
