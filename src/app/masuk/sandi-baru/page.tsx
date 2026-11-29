import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { getSession } from "@/lib/auth/session";
import { Button } from "@/components/ui/button";
import { NewPasswordForm } from "./form";

export const metadata: Metadata = { title: "Sandi baru" };

export const instant = false;

export default async function NewPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ undangan?: string }>;
}) {
  await connection();
  // Sesi di sini datang dari tautan reset/undangan (/auth/callback).
  const session = await getSession();
  const invite = (await searchParams).undangan === "1" && Boolean(session);

  return (
    <main className="grid min-h-dvh place-items-center px-6 py-12">
      <div className="w-full max-w-sm space-y-6">
        <div>
          <h1 className="font-heading text-3xl font-semibold">
            {invite ? "Selamat bergabung" : "Buat sandi baru"}
          </h1>
          <p className="text-muted-foreground mt-2 text-sm">
            {invite
              ? `Buat sandi untuk ${session?.email}.`
              : session?.email
                ? `Untuk ${session.email}.`
                : "Tautan ubah sandi tidak aktif."}
          </p>
        </div>
        {session ? (
          <NewPasswordForm invite={invite} />
        ) : (
          <Button asChild className="w-full">
            <Link href="/masuk?pesan=reset-gagal">Minta tautan baru</Link>
          </Button>
        )}
      </div>
    </main>
  );
}
