import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, CalendarPlus, ChevronRight, LogOut, Syringe } from "lucide-react";
import { VisitStatusBadge } from "@/components/visit-status-badge";
import { cn } from "@/lib/utils";
import type { VisitStatus } from "@/lib/domain/visit-status";
import { signOut } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePortalOwner } from "@/lib/auth/session";
import { getOwnerWithPets } from "@/lib/db/patients";
import { listPortalInvoices, listPortalVisits } from "@/lib/db/portal";
import { listVaccinations } from "@/lib/db/vaccinations";
import { INVOICE_STATUS_LABEL, type InvoiceStatus } from "@/lib/domain/billing";
import { formatRupiah } from "@/lib/domain/money";
import { AddPetSheet, EditProfileSheet } from "../akun-forms";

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
  const session = await requirePortalOwner();
  const dateTimeFormat = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" });

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Button variant="ghost" size="sm" className="-ml-2 md:hidden" asChild>
        <Link href="/portal">
          <ArrowLeft className="size-4" />
          Beranda
        </Link>
      </Button>

      <div>
        <h1 className="font-heading text-2xl font-semibold">{spec.title}</h1>
        <p className="text-muted-foreground mt-1 text-sm">{spec.description}</p>
      </div>

      {section === "riwayat" ? (
        <HistoryContent ownerId={session.ownerId} dateTimeFormat={dateTimeFormat} />
      ) : section === "tagihan" ? (
        <InvoiceContent />
      ) : section === "booking" ? (
        <Card>
          <CardContent className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <span className="bg-accent text-accent-foreground grid size-12 shrink-0 place-items-center rounded-xl">
              <CalendarPlus className="size-6" />
            </span>
            <div className="flex-1">
              <p className="font-semibold">Booking jadwal dokter</p>
              <p className="text-muted-foreground text-sm">
                Pilih tanggal dan jam yang kosong. Konfirmasi dikirim lewat WhatsApp.
              </p>
            </div>
            <Button asChild>
              <Link href="/booking">Pilih jadwal</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <AccountContent ownerId={session.ownerId} />
      )}
    </div>
  );
}

async function HistoryContent({
  ownerId,
  dateTimeFormat,
}: {
  ownerId: string;
  dateTimeFormat: Intl.DateTimeFormat;
}) {
  const [visits, owner] = await Promise.all([listPortalVisits(), getOwnerWithPets(ownerId)]);
  const vaccinations = (await Promise.all((owner?.pets ?? []).map((pet) => listVaccinations(pet.id)))).flat();
  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Syringe className="text-primary size-4" />
            Kartu vaksin
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-2">
          {owner?.pets.map((pet) => (
            <Link
              key={pet.id}
              href={`/portal/vaksin/${pet.id}`}
              className="hover:border-primary flex h-14 items-center justify-between rounded-lg border px-4 text-sm transition-colors"
            >
              <span>
                <span className="font-medium">{pet.name}</span>
                <span className="text-muted-foreground"> · {vaccinations.filter((item) => item.pet_id === pet.id).length} vaksin</span>
              </span>
              <ChevronRight className="text-muted-foreground size-4" />
            </Link>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Riwayat kunjungan</CardTitle>
        </CardHeader>
        <CardContent className="px-0">
          {visits.length === 0 ? (
            <p className="text-muted-foreground px-4 text-sm">Belum ada riwayat kunjungan.</p>
          ) : (
            <ul className="divide-y">
              {visits.map((visit) => (
                <li key={visit.id} className="flex items-start justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {visit.pet_name} <span className="text-muted-foreground font-normal">· {visit.service_name ?? "Kunjungan"}</span>
                    </p>
                    <p className="text-muted-foreground tabular text-xs">
                      {dateTimeFormat.format(new Date(visit.scheduled_at ?? visit.created_at))}
                    </p>
                    {visit.chief_complaint && <p className="mt-1 text-sm">{visit.chief_complaint}</p>}
                  </div>
                  <VisitStatusBadge status={visit.status as VisitStatus} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

const INVOICE_TONE: Record<string, string> = {
  paid: "bg-success/10 text-success",
  void: "bg-muted text-muted-foreground",
};

async function InvoiceContent() {
  const invoices = await listPortalInvoices();
  if (invoices.length === 0) {
    return (
      <Card>
        <CardContent className="text-muted-foreground py-8 text-center text-sm">Belum ada tagihan.</CardContent>
      </Card>
    );
  }
  return (
    <Card className="py-0">
      <ul className="divide-y">
        {invoices.map((invoice) => (
          <li key={invoice.id}>
            <Link
              href={`/portal/tagihan/${invoice.id}`}
              className="hover:bg-muted/50 flex items-center justify-between gap-3 px-4 py-3.5"
            >
              <div className="min-w-0">
                <p className="tabular font-medium">{invoice.number}</p>
                <p className="text-muted-foreground text-xs">{invoice.pet_name ?? "Kunjungan"}</p>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <p className="tabular text-sm font-semibold">
                    {invoice.status === "void"
                      ? "-"
                      : invoice.status === "paid"
                        ? formatRupiah(invoice.total)
                        : `Sisa ${formatRupiah(invoice.total - invoice.paid_amount)}`}
                  </p>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[11px] font-medium",
                      INVOICE_TONE[invoice.status] ?? "bg-warning/10 text-warning",
                    )}
                  >
                    {INVOICE_STATUS_LABEL[invoice.status as InvoiceStatus] ?? invoice.status}
                  </span>
                </div>
                <ChevronRight className="text-muted-foreground size-4" />
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

async function AccountContent({ ownerId }: { ownerId: string }) {
  const data = await getOwnerWithPets(ownerId);
  if (!data) return null;
  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Data klien</CardTitle>
          <EditProfileSheet owner={data.owner} />
        </CardHeader>
        <CardContent>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">Nama</dt>
              <dd className="font-medium">{data.owner.full_name}</dd>
            </div>
            {data.owner.phone && (
              <div>
                <dt className="text-muted-foreground">WhatsApp</dt>
                <dd className="tabular font-medium">{data.owner.phone}</dd>
              </div>
            )}
            {data.owner.address && (
              <div className="sm:col-span-2">
                <dt className="text-muted-foreground">Alamat</dt>
                <dd className="font-medium">{data.owner.address}</dd>
              </div>
            )}
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Hewan saya</CardTitle>
          <AddPetSheet />
        </CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-2">
          {data.pets.map((pet) => (
            <div key={pet.id} className="rounded-lg border px-4 py-3 text-sm">
              <p className="font-medium">{pet.name}</p>
              <p className="text-muted-foreground text-xs">
                {pet.species}
                {pet.breed ? ` · ${pet.breed}` : ""}
                {pet.weight_kg ? ` · ${pet.weight_kg} kg` : ""}
              </p>
            </div>
          ))}
        </CardContent>
      </Card>

      <form action={signOut}>
        <Button type="submit" variant="outline" className="gap-2">
          <LogOut className="size-4" />
          Keluar dari akun
        </Button>
      </form>
    </div>
  );
}
