import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Construction, LogOut } from "lucide-react";
import { signOut } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const SECTIONS: Record<string, { title: string; description: string; items: string[] }> = {
  booking: {
    title: "Booking",
    description: "Pilih hewan, layanan, dokter, dan waktu.",
    items: [
      "Slot yang tersedia sesuai jadwal dokter",
      "Konfirmasi lewat WhatsApp",
      "Ubah jadwal tanpa menelepon klinik",
    ],
  },
  riwayat: {
    title: "Riwayat",
    description: "Semua kunjungan, resep, dan vaksin per hewan.",
    items: [
      "Timeline kunjungan",
      "Kartu vaksin digital (PDF)",
      "Resep dan instruksi obat",
    ],
  },
  tagihan: {
    title: "Tagihan",
    description: "Invoice terbuka dan riwayat pembayaran.",
    items: [
      "Rincian layanan dan obat",
      "QRIS atau transfer",
      "Unduh struk",
    ],
  },
  akun: {
    title: "Akun",
    description: "Data kontak dan hewan.",
    items: [
      "Ubah nomor WhatsApp",
      "Tambah atau arsipkan hewan",
      "Keluar dari akun",
    ],
  },
};

export const instant = false;

export default async function PortalSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  const spec = SECTIONS[section];
  if (!spec) notFound();

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" className="-ml-2" asChild>
        <Link href="/portal">
          <ArrowLeft className="size-4" />
          Beranda
        </Link>
      </Button>

      <div>
        <h1 className="font-heading text-xl font-semibold">{spec.title}</h1>
        <p className="text-muted-foreground mt-1 text-sm">{spec.description}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Construction className="size-4" />
            Belum dibangun
          </CardTitle>
          <CardDescription>Masuk milestone M3 (portal klien).</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="list-inside list-disc space-y-1.5 text-sm">
            {spec.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {section === "akun" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Sesi</CardTitle>
            <CardDescription>Keluar dari akun di perangkat ini.</CardDescription>
          </CardHeader>
          <CardContent>
            <form action={signOut}>
              <Button type="submit" variant="outline" className="gap-2">
                <LogOut className="size-4" />
                Keluar
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
