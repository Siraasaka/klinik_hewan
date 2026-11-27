import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Construction, LogOut } from "lucide-react";
import { signOut } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getSession } from "@/lib/auth/session";
import { getOwnerWithPets } from "@/lib/db/patients";
import { listPortalInvoices, listPortalVisits } from "@/lib/db/portal";
import { listVaccinations } from "@/lib/db/vaccinations";
import { INVOICE_STATUS_LABEL, type InvoiceStatus } from "@/lib/domain/billing";
import { formatRupiah } from "@/lib/domain/money";
import { VISIT_STATUS_LABEL } from "@/lib/domain/visit-status";
import { redirect } from "next/navigation";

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
  const session = await getSession();
  if (!session?.ownerId) redirect("/masuk");
  const dateTimeFormat = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" });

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

      {section === "riwayat" ? (
        <HistoryContent dateTimeFormat={dateTimeFormat} />
      ) : section === "tagihan" ? (
        <InvoiceContent />
      ) : <Card>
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
      </Card>}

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

async function HistoryContent({ dateTimeFormat }: { dateTimeFormat: Intl.DateTimeFormat }) {
  const [visits, session] = await Promise.all([listPortalVisits(), getSession()]);
  if (!session?.ownerId) return null;
  const owner = await getOwnerWithPets(session.ownerId);
  const vaccinations = (await Promise.all((owner?.pets ?? []).map((pet) => listVaccinations(pet.id)))).flat();
  return <div className="space-y-3">
    <Card><CardHeader><CardTitle className="text-base">Riwayat kunjungan</CardTitle></CardHeader><CardContent className="space-y-2">
      {visits.length === 0 ? <p className="text-muted-foreground text-sm">Belum ada riwayat kunjungan.</p> : visits.map((visit) => <article key={visit.id} className="rounded-lg border p-3"><div className="flex justify-between gap-3"><div><p className="font-medium">{visit.pet_name} · {visit.service_name ?? "Kunjungan"}</p><p className="text-muted-foreground text-xs">{visit.scheduled_at ? dateTimeFormat.format(new Date(visit.scheduled_at)) : dateTimeFormat.format(new Date(visit.created_at))}</p></div><span className="text-xs">{VISIT_STATUS_LABEL[visit.status as keyof typeof VISIT_STATUS_LABEL] ?? visit.status}</span></div>{visit.chief_complaint && <p className="mt-2 text-sm">{visit.chief_complaint}</p>}</article>)}</CardContent></Card>
    <Card><CardHeader><CardTitle className="text-base">Kartu vaksin</CardTitle></CardHeader><CardContent className="space-y-2">
      {owner?.pets.map((pet) => <Link key={pet.id} href={`/portal/vaksin/${pet.id}`} className="flex items-center justify-between rounded-lg border p-3 text-sm hover:bg-muted"><span>{pet.name}<span className="text-muted-foreground"> · {vaccinations.filter((item) => item.pet_id === pet.id).length} catatan</span></span><ArrowLeft className="size-4 rotate-180" /></Link>)}
    </CardContent></Card>
  </div>;
}

async function InvoiceContent() {
  const invoices = await listPortalInvoices();
  return <Card><CardHeader><CardTitle className="text-base">Tagihan saya</CardTitle></CardHeader><CardContent className="space-y-2">{invoices.length === 0 ? <p className="text-muted-foreground text-sm">Belum ada tagihan.</p> : invoices.map((invoice) => <Link key={invoice.id} href={`/portal/tagihan/${invoice.id}`} className="flex items-center justify-between rounded-lg border p-3 hover:bg-muted"><div><p className="font-medium">{invoice.number}</p><p className="text-muted-foreground text-xs">{invoice.pet_name ?? "Kunjungan"} · {INVOICE_STATUS_LABEL[invoice.status as InvoiceStatus] ?? invoice.status}</p></div><p className="tabular-nums text-sm font-medium">{invoice.status === "void" ? "—" : formatRupiah(invoice.total - invoice.paid_amount)}</p></Link>)}</CardContent></Card>;
}
