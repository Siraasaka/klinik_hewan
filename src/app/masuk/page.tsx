import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { PawPrint } from "lucide-react";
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
    <main className="grid min-h-dvh lg:grid-cols-2">
      <div className="flex flex-col justify-center px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <Link href="/" className="mb-10 inline-flex items-center gap-2">
            <span className="bg-primary text-primary-foreground grid size-9 place-items-center rounded-lg">
              <PawPrint className="size-5" />
            </span>
            <span className="font-heading text-lg font-semibold">Klinik Hewan</span>
          </Link>

          <h1 className="text-2xl font-semibold">Masuk ke dashboard</h1>
          <p className="text-muted-foreground mt-1 mb-8 text-sm">
            Gunakan akun staf klinik. Portal klien memakai akun terpisah.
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

      <aside className="bg-primary relative hidden overflow-hidden lg:block">
        <div className="absolute inset-0 opacity-[0.07] [background-image:radial-gradient(circle_at_1px_1px,white_1px,transparent_0)] [background-size:24px_24px]" />
        <div className="relative flex h-full flex-col justify-end p-12 text-primary-foreground">
          <blockquote className="max-w-md">
            <p className="font-heading text-3xl leading-snug font-medium text-balance">
              “Satu tempat untuk antrean, rekam medis, resep, dan tagihan — tanpa
              kertas berpindah meja.”
            </p>
            <footer className="mt-6 text-sm opacity-80">
              Rencana operasional Klinik Hewan
            </footer>
          </blockquote>
        </div>
      </aside>
    </main>
  );
}
