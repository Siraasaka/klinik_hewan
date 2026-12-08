import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  Cat,
  ChevronRight,
  ClipboardList,
  Dog,
  MessageCircle,
  Plus,
  Syringe,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { requirePortalOwner } from "@/lib/auth/session";
import { clinicInfoFromProfile } from "@/lib/clinic-info";
import { getPublicClinic } from "@/lib/db/clinic";
import { getOwnerWithPets } from "@/lib/db/patients";
import { listPortalInvoices, listPortalVisits, type PortalVisit } from "@/lib/db/portal";
import { listVaccinations } from "@/lib/db/vaccinations";
import { formatRupiah } from "@/lib/domain/money";
import { petAgeLabel } from "@/lib/domain/patient";
import { VISIT_STATUS_LABEL, type VisitStatus } from "@/lib/domain/visit-status";
import { cn } from "@/lib/utils";

export const instant = false;

const TZ = "Asia/Jakarta";
const dateFormat = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: TZ });
const dateTimeFormat = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: TZ });
const weekdayFmt = new Intl.DateTimeFormat("id-ID", { weekday: "short", timeZone: TZ });
const dayFmt = new Intl.DateTimeFormat("id-ID", { day: "numeric", timeZone: TZ });

const UPCOMING = ["booked", "confirmed"];
const SKIP_HISTORY = ["booked", "confirmed", "cancelled", "no_show", "rescheduled"];

const Label = ({ children }: { children: React.ReactNode }) => (
  <p className="text-muted-foreground text-[11px] font-bold tracking-wider uppercase">{children}</p>
);

function HistoryRow({ visit }: { visit: PortalVisit }) {
  const date = new Date(visit.scheduled_at ?? visit.created_at);
  const done = ["completed", "paid"].includes(visit.status);
  return (
    <li className="flex items-center gap-4 border-t px-5 py-3.5 first:border-t-0">
      <span className="w-12 shrink-0 overflow-hidden rounded-xl border text-center">
        <span className="bg-primary text-primary-foreground block py-0.5 text-[10px] font-bold uppercase">
          {weekdayFmt.format(date)}
        </span>
        <span className="font-heading block py-1 text-lg leading-none font-semibold">{dayFmt.format(date)}</span>
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-heading truncate font-semibold">
          {visit.service_name ?? visit.chief_complaint ?? "Kunjungan"}
        </p>
        <p className="text-muted-foreground truncate text-sm">
          {visit.pet_name}
          {visit.doctor_name ? ` · ${visit.doctor_name}` : ""} · {dateFormat.format(date)}
        </p>
      </div>
      <span
        className={cn(
          "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold",
          done ? "bg-success/10 text-success" : "bg-info/10 text-info",
        )}
      >
        <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
        {VISIT_STATUS_LABEL[visit.status as VisitStatus] ?? visit.status}
      </span>
    </li>
  );
}

function Shortcut({
  href,
  icon: Icon,
  title,
  note,
  tone,
  external,
  tour,
}: {
  href: string;
  icon: LucideIcon;
  title: string;
  note: string;
  tone: string;
  external?: boolean;
  tour?: string;
}) {
  return (
    <Link
      href={href}
      data-tour={tour}
      {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
      className="hover:border-primary flex items-center gap-3.5 rounded-2xl border p-3 transition-colors"
    >
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", tone)}>
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        <span className="text-muted-foreground block text-xs">{note}</span>
      </span>
      <ChevronRight className="text-muted-foreground size-4" />
    </Link>
  );
}

export default async function PortalHomePage() {
  const session = await requirePortalOwner();
  const [owner, visits, invoices, profile] = await Promise.all([
    getOwnerWithPets(session.ownerId),
    listPortalVisits(),
    listPortalInvoices(),
    getPublicClinic(),
  ]);
  if (!owner) redirect("/portal/belum-tertaut");
  const clinic = clinicInfoFromProfile(profile);

  const nextVisit = visits
    .filter((visit) => UPCOMING.includes(visit.status) && visit.scheduled_at)
    .sort((a, b) => (a.scheduled_at ?? "").localeCompare(b.scheduled_at ?? ""))[0];
  const history = visits.filter((visit) => !SKIP_HISTORY.includes(visit.status)).slice(0, 4);
  const openInvoices = invoices.filter((invoice) => invoice.status !== "paid" && invoice.status !== "void");
  const openTotal = openInvoices.reduce((sum, invoice) => sum + invoice.total - invoice.paid_amount, 0);
  const firstOpen = openInvoices[0];
  const paidPct = firstOpen && firstOpen.total > 0 ? Math.min(100, (firstOpen.paid_amount / firstOpen.total) * 100) : 0;

  const dueVaccines = (await Promise.all(owner.pets.map((pet) => listVaccinations(pet.id))))
    .flat()
    .filter((item) => item.next_due_on)
    .sort((a, b) => (a.next_due_on ?? "").localeCompare(b.next_due_on ?? ""));
  const nextVaccineFor = (petId: string) => dueVaccines.find((item) => item.pet_id === petId);

  return (
    <div>
      {/* Pita gelap menyambung header, kartu ringkasan menumpang di tepinya */}
      <section className="before:bg-sidebar relative -mt-5 pt-6 pb-24 text-white before:absolute before:inset-y-0 before:left-1/2 before:-z-10 before:w-screen before:-translate-x-1/2 md:-mt-8 md:pt-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-heading text-2xl font-semibold tracking-tight md:text-3xl">
              Halo, {owner.owner.full_name}
            </h1>
            <p className="mt-1 text-white/75">Semua kabar hewanmu ada di sini.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild className="text-foreground rounded-xl bg-white hover:bg-white/90">
              <Link href="/booking">
                <Plus className="size-4" />
                Booking baru
              </Link>
            </Button>
            {openInvoices.length > 0 && (
              <Button
                asChild
                variant="outline"
                className="rounded-xl border-white/35 bg-transparent text-white hover:bg-white/10 hover:text-white"
              >
                <Link href="/portal/tagihan">Bayar tagihan</Link>
              </Button>
            )}
          </div>
        </div>
      </section>

      <div className="relative -mt-16 grid gap-4 lg:grid-cols-[1.25fr_1fr_1fr]">
        <section data-tour="client-pets" className="bg-card rounded-3xl border p-5">
          <Label>Hewan saya</Label>
          <ul className="mt-2 space-y-1">
            {owner.pets.map((pet) => {
              const Icon = pet.species.toLowerCase() === "anjing" || pet.species === "dog" ? Dog : Cat;
              const age = petAgeLabel(pet.birth_date);
              const vaccine = nextVaccineFor(pet.id);
              return (
                <li key={pet.id}>
                  <Link
                    href={`/portal/vaksin/${pet.id}`}
                    className="hover:bg-muted/60 -mx-2 flex items-center gap-4 rounded-2xl p-2 transition-colors"
                  >
                    <span className="bg-pastel-peach grid size-14 shrink-0 place-items-center rounded-full text-[oklch(0.5_0.1_55)]">
                      <Icon className="size-7" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="font-heading block truncate text-lg font-semibold capitalize">{pet.name}</span>
                      <span className="text-muted-foreground block truncate text-sm capitalize">
                        {[pet.species, pet.breed, age].filter(Boolean).join(" · ")}
                      </span>
                      {vaccine?.next_due_on && (
                        <span className="bg-warning/10 text-warning mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold">
                          <Syringe className="size-3" />
                          Vaksin {dateFormat.format(new Date(`${vaccine.next_due_on}T12:00:00+07:00`))}
                        </span>
                      )}
                    </span>
                    <ChevronRight className="text-muted-foreground size-4" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        <section data-tour="client-next" className="bg-card rounded-3xl border p-5">
          <Label>Kunjungan berikutnya</Label>
          <p className="font-heading mt-2 text-2xl font-semibold">
            {nextVisit ? nextVisit.pet_name : "Belum ada"}
          </p>
          <p className="text-muted-foreground text-sm">
            {nextVisit?.scheduled_at
              ? `${nextVisit.service_name ?? "Kunjungan"} · ${dateTimeFormat.format(new Date(nextVisit.scheduled_at))}`
              : "Jadwalkan saat hewan butuh perawatan."}
          </p>
          <Button asChild variant="outline" size="sm" className="mt-4 rounded-xl">
            <Link href={nextVisit ? "/portal/booking" : "/booking"}>
              {nextVisit ? "Lihat booking" : "Buat booking"}
              <ArrowRight className="size-4" />
            </Link>
          </Button>
        </section>

        <section data-tour="client-bills" className="bg-card rounded-3xl border p-5">
          <Label>Tagihan terbuka</Label>
          <p className="font-heading mt-2 text-2xl font-semibold tabular-nums">
            {openInvoices.length ? formatRupiah(openTotal) : "Lunas semua"}
          </p>
          <p className="text-muted-foreground text-sm tabular-nums">
            {firstOpen
              ? openInvoices.length > 1
                ? `${openInvoices.length} invoice belum lunas`
                : firstOpen.paid_amount > 0
                  ? `${firstOpen.number} · sisa dari ${formatRupiah(firstOpen.total)}`
                  : firstOpen.number
              : "Tidak ada tagihan yang perlu dibayar."}
          </p>
          {firstOpen && (
            <>
              {openInvoices.length === 1 && (
                <div className="bg-muted mt-3 h-1.5 overflow-hidden rounded-full" aria-hidden="true">
                  <div className="bg-success h-full rounded-full" style={{ width: `${paidPct}%` }} />
                </div>
              )}
              <Button asChild size="sm" className="mt-4 rounded-xl">
                <Link href={openInvoices.length > 1 ? "/portal/tagihan" : `/portal/tagihan/${firstOpen.id}`}>
                  Bayar sekarang
                </Link>
              </Button>
            </>
          )}
        </section>
      </div>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[1.6fr_1fr]">
        <section className="bg-card overflow-hidden rounded-3xl border">
          <div className="flex items-center justify-between border-b px-5 py-4">
            <h2 className="font-heading font-semibold">Riwayat periksa</h2>
            <Link href="/portal/booking" className="text-primary text-sm font-semibold">
              Lihat semua
            </Link>
          </div>
          {history.length ? (
            <ul>
              {history.map((visit) => (
                <HistoryRow key={visit.id} visit={visit} />
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground px-5 py-10 text-center text-sm">Belum ada riwayat periksa.</p>
          )}
        </section>

        <section className="bg-card rounded-3xl border">
          <h2 className="font-heading border-b px-5 py-4 font-semibold">Pintasan</h2>
          <div className="space-y-2.5 p-4">
            {owner.pets[0] && (
              <Shortcut
                href={`/portal/vaksin/${owner.pets[0].id}`}
                icon={Syringe}
                title="Kartu vaksin"
                note="Lihat atau tunjukkan di klinik"
                tone="bg-pastel-sky text-[oklch(0.5_0.12_240)]"
              />
            )}
            <Shortcut
              href="/portal/kabar"
              icon={ClipboardList}
              title="Kabar rawat inap"
              note="Catatan harian dari klinik"
              tone="bg-pastel-mint text-primary"
              tour="client-news"
            />
            {clinic.whatsapp && (
              <Shortcut
                href={`https://wa.me/${clinic.whatsapp}`}
                icon={MessageCircle}
                title="Chat klinik"
                note="WhatsApp"
                tone="bg-pastel-butter text-[oklch(0.5_0.11_80)]"
                external
              />
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
