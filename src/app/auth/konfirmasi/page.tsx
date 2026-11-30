import type { Metadata } from "next";
import Link from "next/link";
import { MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { confirmEmailAction } from "./actions";

export const metadata: Metadata = { title: "Konfirmasi email" };

export const instant = false;

const COPY: Record<string, { title: string; button: string }> = {
  invite: { title: "Terima undangan", button: "Terima undangan" },
  recovery: { title: "Ubah kata sandi", button: "Lanjut buat sandi baru" },
};

export default async function KonfirmasiPage({
  searchParams,
}: {
  searchParams: Promise<{ token_hash?: string; type?: string }>;
}) {
  const { token_hash = "", type = "email" } = await searchParams;
  const copy = COPY[type] ?? { title: "Verifikasi email", button: "Verifikasi email" };

  return (
    <main className="grid min-h-dvh place-items-center px-6 py-12">
      <div className="w-full max-w-sm space-y-6 text-center">
        <span className="bg-accent text-accent-foreground mx-auto grid size-14 place-items-center rounded-2xl">
          <MailCheck className="size-7" />
        </span>
        <h1 className="font-heading text-3xl font-semibold">{copy.title}</h1>
        {token_hash ? (
          <form action={confirmEmailAction}>
            <input type="hidden" name="token_hash" value={token_hash} />
            <input type="hidden" name="type" value={type} />
            <Button type="submit" className="w-full">
              {copy.button}
            </Button>
          </form>
        ) : (
          <Button asChild className="w-full">
            <Link href="/masuk">Ke halaman masuk</Link>
          </Button>
        )}
      </div>
    </main>
  );
}
