import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarPlus,
  ChevronRight,
  ClipboardList,
  Clock,
  LogOut,
} from "lucide-react";
import { BackLink } from "@/components/back-link";
import { VisitStatusBadge } from "@/components/visit-status-badge";
import { cn } from "@/lib/utils";
import type { VisitStatus } from "@/lib/domain/visit-status";
import { signOut } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePortalOwner } from "@/lib/auth/session";
import { getOwnerWithPets } from "@/lib/db/patients";
import {
  listMyBookingRequests,
  listPortalBoarding,
  listPortalInvoices,
  listPortalVisits,
  type PortalBookingRequest,
  type PortalBoardingLog,
} from "@/lib/db/portal";
import { INVOICE_STATUS_LABEL, type InvoiceStatus } from "@/lib/domain/billing";
import { formatRupiah } from "@/lib/domain/money";
import { AddPetSheet, EditProfileSheet } from "../akun-forms";

const SECTIONS: Record<string, { title: string; description: string }> = {
  booking: { title: "Booking", description: "Buat booking baru dan pantau statusnya." },
  kabar: {
    title: "Kabar",
    description: "Catatan harian hewan yang sedang dirawat atau dititipkan.",
  },
  tagihan: { title: "Tagihan", description: "Invoice terbuka dan riwayat pembayaran." },
  akun: { title: "Akun", description: "Data kontak dan hewan." },
};

export const instant = false;

export default async function PortalSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  // Riwayat digabung ke halaman Booking.
  if (section === "riwayat") redirect("/portal/booking");
  const spec = SECTIONS[section];
  if (!spec) notFound();
  const session = await requirePortalOwner();
  const dateTimeFormat = new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  });

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Button variant="ghost" size="sm" className="-ml-2 md:hidden" asChild>
        <BackLink href="/portal">
          <ArrowLeft className="size-4" />
          Kembali
        </BackLink>
      </Button>

      <div>
        <h1 className="font-heading text-2xl font-semibold">{spec.title}</h1>
        <p className="text-muted-foreground mt-1 text-sm">{spec.description}</p>
      </div>

      {section === "tagihan" ? (
        <InvoiceContent />
      ) : section === "booking" ? (
        <BookingContent dateTimeFormat={dateTimeFormat} />
      ) : section === "kabar" ? (
        <KabarContent dateTimeFormat={dateTimeFormat} />
      ) : (
        <AccountContent ownerId={session.ownerId} />
      )}
    </div>
  );
}

const REQUEST_BADGE: Record<PortalBookingRequest["status"], { label: string; tone: string }> = {
  pending: { label: "Menunggu persetujuan", tone: "bg-warning/15 text-warning" },
  rejected: { label: "Ditolak", tone: "bg-destructive/10 text-destructive" },
  cancelled: { label: "Dibatalkan", tone: "bg-muted text-muted-foreground" },
};

function StatusPill({ label, tone }: { label: string; tone: string }) {
  return (
    <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", tone)}>
      {label}
    </span>
  );
}

function BookingLine({
  petName,
  service,
  when,
  extra,
  badge,
}: {
  petName: string;
  service: string;
  when: string;
  extra?: string | null;
  badge: React.ReactNode;
}) {
  return (
    <li className="flex items-start justify-between gap-3 px-4 py-3">
      <div className="min-w-0">
        <p className="font-medium">
          {petName} <span className="text-muted-foreground font-normal">· {service}</span>
        </p>
        <p className="text-muted-foreground tabular text-xs">{when}</p>
        {extra && <p className="mt-1 text-sm">{extra}</p>}
      </div>
      {badge}
    </li>
  );
}

/**
 * Booking klien di satu halaman: tombol booking baru, permintaan yang masih
 * menunggu persetujuan klinik, lalu riwayat (kunjungan + permintaan ditolak).
 */
async function BookingContent({ dateTimeFormat }: { dateTimeFormat: Intl.DateTimeFormat }) {
  const [requests, visits] = await Promise.all([listMyBookingRequests(), listPortalVisits()]);
  const pending = requests.filter((request) => request.status === "pending");
  const history = [
    ...visits.map((visit) => ({ kind: "visit" as const, at: visit.scheduled_at ?? visit.created_at, visit })),
    ...requests
      .filter((request) => request.status !== "pending")
      .map((request) => ({ kind: "request" as const, at: request.scheduled_at, request })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const when = (iso: string) => dateTimeFormat.format(new Date(iso));

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
          <span className="bg-accent text-accent-foreground grid size-12 shrink-0 place-items-center rounded-xl">
            <CalendarPlus className="size-6" />
          </span>
          <div className="flex-1">
            <p className="font-semibold">Booking jadwal dokter</p>
            <p className="text-muted-foreground text-sm">Pilih tanggal dan jam yang kosong.</p>
          </div>
          <Button asChild>
            <Link href="/booking">Booking baru</Link>
          </Button>
        </CardContent>
      </Card>

      {pending.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Clock className="text-warning size-4" />
              Menunggu persetujuan
            </CardTitle>
          </CardHeader>
          <CardContent className="px-0">
            <ul className="divide-y">
              {pending.map((request) => (
                <BookingLine
                  key={request.id}
                  petName={request.pet_name}
                  service={request.service_name ?? "Konsultasi"}
                  when={`${when(request.scheduled_at)} · ${request.doctor_name ?? "Dokter"}`}
                  extra={request.reference}
                  badge={<StatusPill {...REQUEST_BADGE.pending} />}
                />
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Riwayat booking</CardTitle>
        </CardHeader>
        <CardContent className="px-0">
          {history.length === 0 ? (
            <p className="text-muted-foreground px-4 text-sm">Belum ada booking.</p>
          ) : (
            <ul className="divide-y">
              {history.map((item) =>
                item.kind === "visit" ? (
                  <BookingLine
                    key={item.visit.id}
                    petName={item.visit.pet_name}
                    service={item.visit.service_name ?? "Kunjungan"}
                    when={when(item.at)}
                    extra={item.visit.chief_complaint}
                    badge={<VisitStatusBadge status={item.visit.status as VisitStatus} />}
                  />
                ) : (
                  <BookingLine
                    key={item.request.id}
                    petName={item.request.pet_name}
                    service={item.request.service_name ?? "Konsultasi"}
                    when={when(item.at)}
                    extra={item.request.decision_note ? `Alasan: ${item.request.decision_note}` : null}
                    badge={<StatusPill {...REQUEST_BADGE[item.request.status]} />}
                  />
                ),
              )}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

const BOARDING_KIND_LABEL = { inap: "Rawat inap", penitipan: "Penitipan" } as const;

const LOG_KIND_LABEL: Record<PortalBoardingLog["kind"], string> = {
  note: "Catatan",
  feeding: "Makan",
  medication: "Obat",
  vitals: "Tanda vital",
  photo: "Foto",
};

async function KabarContent({ dateTimeFormat }: { dateTimeFormat: Intl.DateTimeFormat }) {
  const stays = await listPortalBoarding();
  if (stays.length === 0) {
    return (
      <Card>
        <CardContent className="py-10 text-center">
          <ClipboardList className="text-muted-foreground/50 mx-auto size-10" />
          <p className="mt-3 text-sm font-medium">
            Tidak ada hewan yang sedang dirawat atau dititipkan.
          </p>
          <p className="text-muted-foreground mt-1 text-sm">
            Kabar harian muncul di sini selama hewan berada di klinik.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {stays.map((stay) => (
        <Card key={stay.id}>
          <CardHeader className="pb-2">
            <CardTitle className="flex flex-wrap items-center gap-2 text-base">
              {stay.pet_name}
              <span className="bg-accent text-accent-foreground rounded-full px-2 py-0.5 text-xs font-medium">
                {BOARDING_KIND_LABEL[stay.kind]}
              </span>
            </CardTitle>
            <p className="text-muted-foreground text-xs">
              {stay.kennel_code ? `Kandang ${stay.kennel_code} · ` : ""}
              Masuk {dateTimeFormat.format(new Date(stay.admitted_at))}
            </p>
          </CardHeader>
          <CardContent className="px-0">
            {stay.logs.length === 0 ? (
              <p className="text-muted-foreground px-4 text-sm">
                Belum ada catatan harian. Petugas akan memperbarui saat ada kabar.
              </p>
            ) : (
              <ul className="divide-y">
                {stay.logs.map((log) => (
                  <li key={log.id} className="px-4 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm font-medium">{LOG_KIND_LABEL[log.kind]}</span>
                      <span className="text-muted-foreground tabular text-xs">
                        {dateTimeFormat.format(new Date(log.recorded_at))}
                      </span>
                    </div>
                    {log.body && <p className="mt-1 text-sm whitespace-pre-line">{log.body}</p>}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      ))}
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
