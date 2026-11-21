import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Construction } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ADMIN_NAV } from "@/lib/nav";

type SectionSpec = {
  title: string;
  description: string;
  items: string[];
  milestone: string;
};

const SECTIONS: Record<string, SectionSpec> = {
  jadwal: {
    title: "Jadwal",
    description: "Kalender booking dan ketersediaan dokter.",
    items: [
      "Slot dokter per hari dengan durasi layanan",
      "Booking internal dan link booking publik",
      "Blokir jadwal untuk cuti atau operasi",
    ],
    milestone: "M1",
  },
  antrean: {
    title: "Antrean",
    description: "Check-in, triase, dan pemanggilan pasien.",
    items: [
      "Nomor antrean harian dengan jalur darurat",
      "Triase: tanda vital dan tingkat urgensi",
      "Perpindahan status tervalidasi state machine",
    ],
    milestone: "M1",
  },
  pasien: {
    title: "Pasien",
    description: "Data pemilik dan hewan, dengan riwayat menempel pada hewan.",
    items: [
      "Satu pemilik bisa punya banyak hewan",
      "Kartu alergi dan kondisi kronis yang menonjol",
      "Pencarian berdasarkan nama hewan, pemilik, atau nomor telepon",
    ],
    milestone: "M1",
  },
  medis: {
    title: "Rekam medis",
    description: "SOAP, tanda vital, diagnosis, dan tindakan.",
    items: [
      "Catatan append-only dengan revisi berjejak",
      "Peringatan alergi sebelum resep dibuat",
      "Kalkulator dosis sebagai saran, wajib disetujui dokter",
    ],
    milestone: "M1",
  },
  farmasi: {
    title: "Farmasi",
    description: "Stok obat berbasis ledger dan batch kedaluwarsa.",
    items: [
      "Stok dihitung dari pergerakan, bukan diedit langsung",
      "FIFO berdasarkan tanggal kedaluwarsa",
      "Peringatan stok minimum dan batch hampir kedaluwarsa",
    ],
    milestone: "M2",
  },
  vaksinasi: {
    title: "Vaksinasi",
    description: "Program vaksin dan pengingat booster otomatis.",
    items: [
      "Kartu vaksin digital per hewan",
      "Jadwal booster dihitung dari interval program",
      "Pengingat WhatsApp H-3 dan H+1",
    ],
    milestone: "M2",
  },
  "rawat-inap": {
    title: "Rawat inap & penitipan",
    description: "Kandang, catatan harian, dan kabar untuk pemilik.",
    items: [
      "Peta kandang dan status hunian",
      "Catatan makan, obat, dan tanda vital harian",
      "Kirim kabar harian ke pemilik lewat outbox",
    ],
    milestone: "M2",
  },
  grooming: {
    title: "Grooming",
    description: "Booking groomer dan hasil kerja.",
    items: [
      "Jadwal per groomer",
      "Catatan kondisi kulit dan foto sebelum/sesudah",
      "Invoice otomatis setelah selesai",
    ],
    milestone: "M2",
  },
  kasir: {
    title: "Kasir",
    description: "Invoice, pembayaran, dan struk.",
    items: [
      "Invoice otomatis dari layanan dan resep",
      "Tunai, transfer, QRIS (lewat adapter)",
      "Struk 58 mm / 80 mm / A5",
    ],
    milestone: "M1",
  },
  pengingat: {
    title: "Pengingat",
    description: "Antrean pesan WhatsApp dan template.",
    items: [
      "Outbox dengan retry dan dead-letter",
      "Template pesan yang bisa diedit",
      "Riwayat pengiriman dan status baca",
    ],
    milestone: "M2",
  },
  laporan: {
    title: "Laporan",
    description: "Ringkasan operasional dan keuangan untuk owner.",
    items: [
      "Pendapatan per layanan dan per dokter",
      "Kunjungan baru vs kontrol",
      "Stok dan obat paling sering dipakai",
    ],
    milestone: "M4",
  },
  pengaturan: {
    title: "Pengaturan",
    description: "Identitas klinik, harga, jadwal, dan hak akses.",
    items: [
      "Nama, alamat, dan logo klinik",
      "Daftar layanan dan harga berlaku",
      "Peran staf dan audit log",
    ],
    milestone: "M1",
  },
};

export const instant = false;

export default async function AdminSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  const spec = SECTIONS[section];

  if (!spec) notFound();

  const navItem = ADMIN_NAV.flatMap((group) => group.items).find(
    (item) => item.href === `/admin/${section}`,
  );

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <div>
        <Button variant="ghost" size="sm" className="-ml-2 mb-2" asChild>
          <Link href="/admin">
            <ArrowLeft className="size-4" />
            Beranda
          </Link>
        </Button>
        <h2 className="font-heading text-2xl font-semibold">{spec.title}</h2>
        <p className="text-muted-foreground mt-1">{spec.description}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Construction className="size-4" />
            Belum dibangun
          </CardTitle>
          <CardDescription>
            Halaman ini masuk milestone {spec.milestone}. Kerangka navigasi dan
            otorisasinya sudah siap.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground mb-2 text-xs font-medium uppercase tracking-wide">
            Yang akan ada di sini
          </p>
          <ul className="list-inside list-disc space-y-1.5 text-sm">
            {spec.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          {navItem?.soon && (
            <p className="text-muted-foreground mt-4 text-xs">
              Menu ini ditandai “segera” di sidebar sampai halamannya berfungsi.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
