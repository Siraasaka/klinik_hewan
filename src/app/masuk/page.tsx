import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import Image from "next/image";
import { ArrowLeft, Check, PawPrint } from "lucide-react";
import loginPhoto from "../../../public/login-kucing.jpg";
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
      <div className="relative flex flex-col justify-center px-6 py-16 sm:px-12 md:py-8">
        <Link
          href="/"
          aria-label="Kembali"
          title="Kembali"
          className="bg-card text-foreground/70 hover:text-primary absolute top-4 left-4 grid size-10 place-items-center rounded-xl ring-1 ring-foreground/10 transition-[translate,color] hover:-translate-x-0.5 sm:top-6 sm:left-6"
        >
          <ArrowLeft className="size-4" />
        </Link>
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3">
            <Link href="/" className="inline-flex items-center gap-2">
              <span className="bg-primary text-primary-foreground grid size-9 place-items-center rounded-xl">
                <PawPrint className="size-5" />
              </span>
              <span className="font-heading text-lg font-semibold">Klinik Hewan</span>
            </Link>
          </div>

          <h1 className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">Masuk ke akunmu</h1>
          <p className="text-muted-foreground mt-2 mb-8">
            Untuk staf klinik dan pemilik hewan.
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

      <aside className="relative m-3 hidden overflow-hidden rounded-[2rem] md:block">
        {/* Foto Unsplash (Sueda Güzeldere, lisensi Unsplash): unsplash.com/photos/BATIVPqWwqw */}
        <Image
          src={loginPhoto}
          alt="Dokter hewan memeriksa kucing"
          priority
          placeholder="blur"
          sizes="50vw"
          className="absolute inset-0 size-full object-cover object-[50%_45%]"
        />
        <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,transparent_40%,oklch(0.22_0.045_186/0.9))]" />
        <div className="absolute inset-x-10 bottom-10 text-white lg:inset-x-12 lg:bottom-12">
          <p className="font-heading max-w-lg text-3xl leading-tight font-semibold text-balance">
            Riwayat periksa, kartu vaksin, dan tagihan hewanmu di satu tempat.
          </p>
          <ul className="mt-5 flex flex-wrap gap-2 text-sm">
            {["Kartu vaksin", "Jadwal kontrol", "Tagihan"].map((item) => (
              <li key={item} className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1.5 backdrop-blur-sm">
                <Check className="size-3.5" />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </main>
  );
}
