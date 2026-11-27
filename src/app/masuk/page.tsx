import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Fredoka } from "next/font/google";
import { ArrowLeft, Cat, Dog, Heart, PawPrint, Rabbit, Syringe, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const cute = Fredoka({ subsets: ["latin"], weight: ["500", "600", "700"] });

const STICKERS: Array<{ icon: LucideIcon; className: string }> = [
  { icon: Cat, className: "top-[14%] left-[14%] -rotate-6 text-primary" },
  { icon: Dog, className: "top-[24%] right-[16%] rotate-6 text-[oklch(0.55_0.12_55)]" },
  { icon: Rabbit, className: "top-[46%] left-[30%] rotate-3 text-[oklch(0.5_0.13_300)]" },
  { icon: Syringe, className: "top-[52%] right-[24%] -rotate-3 text-[oklch(0.5_0.12_240)]" },
  { icon: Heart, className: "top-[34%] left-[56%] -rotate-12 text-[oklch(0.6_0.17_15)]" },
];
import { getSession, landingPath } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { LoginForm } from "./login-form";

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
      <div className="flex flex-col justify-center px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-10 flex items-center justify-between">
            <Link href="/" className="inline-flex items-center gap-2">
              <span className="bg-primary text-primary-foreground grid size-9 place-items-center rounded-xl">
                <PawPrint className="size-5" />
              </span>
              <span className={cn(cute.className, "text-xl font-semibold")}>Klinik Hewan</span>
            </Link>
            <Link href="/" className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm">
              <ArrowLeft className="size-4" />
              Beranda
            </Link>
          </div>

          <h1 className={cn(cute.className, "text-4xl font-semibold")}>Halo, selamat datang</h1>
          <p className="text-muted-foreground mt-2 mb-8">
            Masuk untuk staf klinik dan pemilik hewan.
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

      <aside className="bg-pastel-mint relative m-3 hidden overflow-hidden rounded-[2.5rem] md:block">
        <PawPrint aria-hidden className="text-primary absolute -right-10 -bottom-10 size-56 rotate-12 opacity-10" />
        {STICKERS.map(({ icon: Icon, className }, index) => (
          <span
            key={index}
            aria-hidden
            className={cn(
              "bg-card absolute grid size-16 place-items-center rounded-2xl shadow-[0_10px_28px_-10px_oklch(0.4_0.05_180/0.4)]",
              className,
            )}
          >
            <Icon className="size-8" />
          </span>
        ))}
        <div className="absolute inset-x-0 bottom-0 p-10 lg:p-12">
          <p className={cn(cute.className, "max-w-sm text-3xl leading-tight font-semibold text-balance")}>
            Riwayat periksa, kartu vaksin, dan tagihan hewanmu di satu tempat.
          </p>
        </div>
      </aside>
    </main>
  );
}
