import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  Cat,
  ClipboardList,
  Dog,
  Receipt,
  Syringe,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePortalOwner } from "@/lib/auth/session";
import { getOwnerWithPets } from "@/lib/db/patients";
import { listPortalInvoices, listPortalVisits } from "@/lib/db/portal";
import { listVaccinations } from "@/lib/db/vaccinations";
import { formatRupiah } from "@/lib/domain/money";
import { redirect } from "next/navigation";

export const instant = false;

const dateFormat = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeZone: "Asia/Jakarta",
});
const dateTimeFormat = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

export default async function PortalHomePage() {
  const session = await requirePortalOwner();
  const [owner, visits, invoices] = await Promise.all([
    getOwnerWithPets(session.ownerId),
    listPortalVisits(),
    listPortalInvoices(),
  ]);
  if (!owner) redirect("/portal/belum-tertaut");
  const nextVisit = visits
    .filter(
      (visit) =>
        ["booked", "confirmed"].includes(visit.status) && visit.scheduled_at,
    )
    .sort((a, b) =>
      (a.scheduled_at ?? "").localeCompare(b.scheduled_at ?? ""),
    )[0];
  const openInvoice = invoices.find(
    (invoice) => invoice.status !== "paid" && invoice.status !== "void",
  );
  const dueVaccines = (
    await Promise.all(owner.pets.map((pet) => listVaccinations(pet.id)))
  )
    .flat()
    .filter((item) => item.next_due_on)
    .sort((a, b) => (a.next_due_on ?? "").localeCompare(b.next_due_on ?? ""));
  return (
    <div className="space-y-5">
      <section>
        <p className="text-muted-foreground text-sm">Halo,</p>
        <h1 className="font-heading text-xl font-semibold">
          {owner.owner.full_name}
        </h1>
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          <Card
            data-tour="client-next"
            className="bg-primary text-primary-foreground border-transparent"
          >
            <CardContent className="space-y-3">
              <div className="flex items-center gap-2 text-xs opacity-90">
                <CalendarClock className="size-4" />
                Kunjungan berikutnya
              </div>
              <div>
                <p className="font-heading text-lg font-semibold">
                  {nextVisit
                    ? `${nextVisit.pet_name} · ${nextVisit.service_name ?? "Kunjungan"}`
                    : "Belum ada kunjungan berikutnya"}
                </p>
                <p className="text-sm opacity-90">
                  {nextVisit?.scheduled_at
                    ? dateTimeFormat.format(new Date(nextVisit.scheduled_at))
                    : "Jadwalkan kunjungan saat hewan membutuhkan perawatan."}
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                className="text-foreground"
                asChild
              >
                <Link href={nextVisit ? "/portal/booking" : "/booking"}>
                  {nextVisit ? "Lihat booking" : "Buat booking"}
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
            </CardContent>
          </Card>

          <section data-tour="client-pets" className="space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-sm font-semibold">Hewan saya</h2>
              <Link
                href="/portal/booking"
                className="text-primary text-xs font-medium"
              >
                Riwayat
              </Link>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {owner.pets.map((pet) => {
                const Icon = pet.species.toLowerCase() === "anjing" ? Dog : Cat;
                return (
                  <Link
                    key={pet.id}
                    href={`/portal/vaksin/${pet.id}`}
                    className="bg-card hover:border-primary flex items-center gap-3 rounded-xl border p-3 transition-colors"
                  >
                    <span className="bg-accent text-accent-foreground grid size-10 place-items-center rounded-lg">
                      <Icon className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{pet.name}</p>
                      <p className="text-muted-foreground text-xs">
                        {pet.species}
                        {pet.breed ? ` · ${pet.breed}` : ""}
                        {pet.weight_kg ? ` · ${pet.weight_kg} kg` : ""}
                      </p>
                    </div>
                    <ArrowRight className="text-muted-foreground size-4" />
                  </Link>
                );
              })}
            </div>
          </section>
        </div>

        <aside className="space-y-3">
          <section className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Syringe className="text-warning size-4" />
                  Vaksin berikutnya
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm font-medium">
                  {dueVaccines[0]
                    ? `${owner.pets.find((pet) => pet.id === dueVaccines[0].pet_id)?.name ?? "Hewan"} · ${dueVaccines[0].program_name}`
                    : "Tidak ada jadwal vaksin"}
                </p>
                {dueVaccines[0]?.next_due_on && (
                  <p className="text-muted-foreground text-xs">
                    Jadwal:{" "}
                    {dateFormat.format(
                      new Date(`${dueVaccines[0].next_due_on}T12:00:00+07:00`),
                    )}
                  </p>
                )}
              </CardContent>
            </Card>

            <Card data-tour="client-bills">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Receipt className="text-warning size-4" />
                  Tagihan terbuka
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="tabular text-sm font-medium">
                  {openInvoice
                    ? formatRupiah(openInvoice.total - openInvoice.paid_amount)
                    : "Tidak ada tagihan terbuka"}
                </p>
                {openInvoice && (
                  <p className="text-muted-foreground text-xs">
                    {openInvoice.number}
                  </p>
                )}
              </CardContent>
            </Card>

            <Link
              href="/portal/kabar"
              data-tour="client-news"
              className="bg-card hover:border-primary flex items-center gap-3 rounded-xl border p-4 transition-colors"
            >
              <span className="bg-accent text-accent-foreground grid size-9 shrink-0 place-items-center rounded-lg">
                <ClipboardList className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">Kabar rawat inap</p>
                <p className="text-muted-foreground text-xs">
                  Catatan harian hewan yang dirawat atau dititipkan.
                </p>
              </div>
              <ArrowRight className="text-muted-foreground size-4" />
            </Link>
          </section>

          <div className="grid grid-cols-2 gap-2">
            <Button asChild>
              <Link href="/booking">Booking baru</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/portal/tagihan">Bayar tagihan</Link>
            </Button>
          </div>
        </aside>
      </div>
    </div>
  );
}
