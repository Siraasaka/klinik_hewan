import { redirect } from "next/navigation";
import { connection } from "next/server";
import { LogOut, MessageCircle, UserRoundX } from "lucide-react";
import { signOut } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getSession } from "@/lib/auth/session";
import { getPublicClinic } from "@/lib/db/clinic";

export const instant = false;

/**
 * Akun klien yang login tapi belum tertaut ke data klien: biasanya nomor WA
 * saat daftar sudah dipakai klien lain, jadi trigger signup tidak menautkan
 * otomatis (mencegah orang mengaku nomor orang lain). Staf menautkan lewat
 * Pasien → Klien → Tautkan portal.
 */
export default async function UnlinkedPage() {
  await connection();
  const session = await getSession();
  if (!session) redirect("/masuk");
  if (session.staff) redirect("/admin");
  if (session.ownerId) redirect("/portal");

  const whatsapp = (await getPublicClinic())?.whatsapp;

  return (
    <div className="mx-auto max-w-md py-8">
      <Card>
        <CardContent className="space-y-5 py-8 text-center">
          <span className="bg-warning/10 text-warning mx-auto grid size-14 place-items-center rounded-2xl">
            <UserRoundX className="size-7" />
          </span>
          <div className="space-y-2">
            <h1 className="font-heading text-xl font-semibold">Akun belum tertaut</h1>
            <p className="text-muted-foreground text-sm">
              Nomor WhatsApp akun ini sudah terdaftar di klinik. Minta klinik menautkan akun{" "}
              <span className="text-foreground font-medium">{session.email}</span>.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            {whatsapp && (
              <Button asChild>
                <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noreferrer">
                  <MessageCircle className="size-4" />
                  Hubungi klinik
                </a>
              </Button>
            )}
            <form action={signOut}>
              <Button type="submit" variant="outline" className="w-full">
                <LogOut className="size-4" />
                Keluar
              </Button>
            </form>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
