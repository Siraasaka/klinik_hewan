import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { ArrowLeft, CalendarDays, Clock, PawPrint, Stethoscope } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  listDoctors,
  listPublicBookedSlots,
  listPublicSchedule,
  listPublicTimeOff,
  listServices,
} from "@/lib/db/public-booking";
import {
  addDays,
  assertBookableDate,
  blockPastSlots,
  BOOKING_WINDOW_DAYS,
  findSlot,
  generateSlots,
  isSlotPast,
  SchedulingError,
  slotIso,
  todayWib,
} from "@/lib/domain/scheduling";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { getSession, hasAuthCookie } from "@/lib/auth/session";
import { getOwnerWithPets } from "@/lib/db/patients";
import { BookingForm, type BookingPrefill } from "./forms";

export const instant = false;

export const metadata: Metadata = {
  title: "Booking online",
  description: "Pilih jadwal dokter hewan dan kirim permintaan booking tanpa membuat akun.",
};

type BookingSearch = {
  tanggal?: string;
  dokter?: string;
  jam?: string;
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function dateLabel(date: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(new Date(`${date}T12:00:00+07:00`));
}

const dayFormat = new Intl.DateTimeFormat("id-ID", { weekday: "short", timeZone: "Asia/Jakarta" });
const dateNumFormat = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: "Asia/Jakarta" });

function dayParts(date: string) {
  const d = new Date(`${date}T12:00:00+07:00`);
  return { day: dayFormat.format(d), num: dateNumFormat.format(d) };
}

/** Nama dokter tanpa gelar dobel ("drh. Sari" + title "drh."). */
function doctorLabel(fullName: string, title: string | null): string {
  if (!title || fullName.toLowerCase().startsWith(title.toLowerCase())) return fullName;
  return `${title} ${fullName}`;
}

function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 md:px-6">
        <Link href="/" className="flex items-center gap-2">
          <span className="bg-primary text-primary-foreground grid size-8 place-items-center rounded-lg">
            <PawPrint className="size-4" />
          </span>
          <span className="font-heading font-semibold">Klinik Hewan</span>
        </Link>
        <Link
          href="/"
          className="text-muted-foreground hover:text-foreground flex items-center gap-1.5 text-sm"
        >
          <ArrowLeft className="size-4" />
          Kembali
        </Link>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 md:px-6 md:py-10">
        {children}
      </main>

      <footer className="text-muted-foreground mx-auto w-full max-w-6xl px-4 py-6 text-sm md:px-6">
        Butuh bantuan? Hubungi klinik lewat WhatsApp pada jam praktik.
      </footer>
    </div>
  );
}

export default async function BookingPage({
  searchParams,
}: {
  searchParams: Promise<BookingSearch>;
}) {
  await connection();

  const { tanggal, dokter, jam } = await searchParams;
  const today = todayWib();
  const maxDate = addDays(today, BOOKING_WINDOW_DAYS);

  let date = DATE_RE.test(tanggal ?? "") ? (tanggal as string) : today;
  let dateNotice: string | null = null;

  try {
    assertBookableDate(date);
  } catch (error) {
    if (error instanceof SchedulingError) {
      dateNotice = error.message;
      date = today;
    } else {
      throw error;
    }
  }

  if (!isSupabaseConfigured()) {
    return (
      <PageShell>
        <Card>
          <CardHeader>
            <CardTitle>Booking online belum aktif</CardTitle>
            <CardDescription>
              Database klinik belum tersambung. Silakan hubungi klinik lewat WhatsApp
              untuk membuat jadwal.
            </CardDescription>
          </CardHeader>
        </Card>
      </PageShell>
    );
  }

  let doctors;
  let schedule;
  let timeOff;
  let services;
  let occupied;

  try {
    [doctors, schedule, timeOff, services, occupied] = await Promise.all([
      listDoctors(),
      listPublicSchedule(),
      listPublicTimeOff(),
      listServices(),
      listPublicBookedSlots(date),
    ]);
  } catch (error) {
    console.error("[booking.page]", error);
    return (
      <PageShell>
        <Card>
          <CardHeader>
            <CardTitle>Jadwal belum bisa dimuat</CardTitle>
            <CardDescription>
              Terjadi gangguan saat membaca jadwal dokter. Coba muat ulang halaman ini.
            </CardDescription>
          </CardHeader>
        </Card>
      </PageShell>
    );
  }

  let slots;
  try {
    slots = blockPastSlots(
      generateSlots({
        date,
        rules: schedule.map((row) => ({ ...row, active: true })),
        timeOff,
        occupied: occupied.map((row) => ({
          doctor_id: row.doctor_id,
          start: row.scheduled_at,
          end: row.scheduled_end_at,
        })),
      }),
    );
  } catch (error) {
    console.error("[booking.slots]", error);
    return (
      <PageShell>
        <Card>
          <CardHeader>
            <CardTitle>Jadwal dokter belum lengkap</CardTitle>
            <CardDescription>
              Ada jadwal praktik yang datanya tidak valid. Hubungi klinik untuk
              memesan lewat resepsionis.
            </CardDescription>
          </CardHeader>
        </Card>
      </PageShell>
    );
  }

  const selectedDoctor = dokter ? doctors.find((entry) => entry.id === dokter) : undefined;
  let selectedSlot = undefined;
  let slotNotice: string | null = null;

  if (selectedDoctor && jam) {
    try {
      selectedSlot = findSlot(slots, selectedDoctor.id, slotIso(date, jam));
      if (!selectedSlot) slotNotice = "Jam tersebut tidak ada pada jadwal dokter.";
      else if (!selectedSlot.available) {
        slotNotice = isSlotPast(selectedSlot.start)
          ? "Jam tersebut sudah lewat. Silakan pilih jam lain."
          : "Jam tersebut baru saja terisi. Silakan pilih slot lain.";
        selectedSlot = undefined;
      }
    } catch (error) {
      if (error instanceof SchedulingError) slotNotice = "Pilihan jam tidak valid.";
      else throw error;
    }
  }

  const availableCount = slots.filter((slot) => slot.available).length;

  // Klien yang sudah login: isi nama, nomor, dan daftar hewan otomatis.
  // Pengunjung anonim (mayoritas) tidak punya cookie sesi; jangan panggil Auth
  // hanya untuk menemukan bahwa tidak ada sesi (satu roundtrip per kunjungan).
  let prefill: BookingPrefill | undefined;
  if (hasAuthCookie((await cookies()).getAll())) {
    try {
      const session = await getSession();
      if (session?.ownerId) {
        const data = await getOwnerWithPets(session.ownerId);
        if (data) {
          prefill = {
            ownerName: data.owner.full_name,
            phone: data.owner.phone,
            email: data.owner.email ?? "",
            pets: data.pets.map((pet) => ({ id: pet.id, name: pet.name, species: pet.species })),
          };
        }
      }
    } catch (error) {
      console.error("[booking.prefill]", error);
    }
  }

  return (
    <PageShell>
      <div>
        <h1 className="font-heading text-3xl font-semibold tracking-tight">Booking jadwal</h1>
        <p className="text-muted-foreground mt-2 max-w-xl">
          {prefill
            ? "Pilih tanggal dan jam. Data kamu dan hewanmu sudah terisi dari akun."
            : "Pilih tanggal dan jam, lalu isi data hewan. Tidak perlu akun. Resepsionis mengonfirmasi lewat WhatsApp."}
        </p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <section className="bg-card space-y-4 rounded-xl p-5 ring-1 ring-foreground/10">
            <h2 className="flex items-center gap-2 font-semibold">
              <CalendarDays className="text-primary size-5" />
              Pilih tanggal
            </h2>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
              {Array.from({ length: 14 }, (_, index) => addDays(today, index)).map((day, index) => {
                const parts = dayParts(day);
                const active = day === date;
                return (
                  <Link
                    key={day}
                    href={`/booking?tanggal=${day}`}
                    aria-current={active ? "date" : undefined}
                    className={cn(
                      "flex h-16 flex-col items-center justify-center rounded-lg border text-sm transition-colors",
                      index >= 12 && "hidden sm:flex",
                      active
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background hover:border-primary hover:text-primary",
                    )}
                  >
                    <span className={cn("text-xs", active ? "opacity-90" : "text-muted-foreground")}>
                      {day === today ? "Hari ini" : parts.day}
                    </span>
                    <span className="tabular font-semibold">{parts.num}</span>
                  </Link>
                );
              })}
            </div>
            <details>
              <summary className="text-primary cursor-pointer text-sm font-medium">
                Tanggal lain
              </summary>
              <form method="get" className="mt-3 flex flex-wrap items-end gap-2">
                <div className="space-y-1.5">
                  <Label htmlFor="tanggal">Tanggal</Label>
                  <Input
                    id="tanggal"
                    name="tanggal"
                    type="date"
                    defaultValue={date}
                    min={today}
                    max={maxDate}
                    className="w-44"
                  />
                </div>
                <Button type="submit" variant="outline">
                  Tampilkan
                </Button>
              </form>
            </details>
            {dateNotice && <p className="text-destructive text-sm">{dateNotice}</p>}
          </section>

          <section className="space-y-3">
            <h2 className="flex flex-wrap items-center gap-x-2 font-semibold">
              <span className="flex items-center gap-2">
                <Clock className="text-primary size-5" />
                Pilih jam
              </span>
              <span className="text-muted-foreground text-sm font-normal">{dateLabel(date)}</span>
            </h2>

            {doctors.length === 0 ? (
              <div className="bg-card rounded-xl px-5 py-10 text-center ring-1 ring-foreground/10">
                <Stethoscope className="text-muted-foreground mx-auto size-8" />
                <p className="mt-3 font-medium">Belum ada dokter aktif</p>
                <p className="text-muted-foreground mt-1 text-sm">Hubungi klinik untuk membuat jadwal.</p>
              </div>
            ) : availableCount === 0 ? (
              <div className="bg-card rounded-xl px-5 py-10 text-center ring-1 ring-foreground/10">
                <CalendarDays className="text-muted-foreground mx-auto size-8" />
                <p className="mt-3 font-medium">Tidak ada jam kosong di tanggal ini</p>
                <p className="text-muted-foreground mt-1 text-sm">Pilih tanggal lain di atas.</p>
              </div>
            ) : (
              doctors.map((doctor) => {
                const doctorSlots = slots.filter((slot) => slot.doctor_id === doctor.id);
                if (doctorSlots.length === 0) return null;
                const free = doctorSlots.filter((slot) => slot.available).length;
                return (
                  <div key={doctor.id} className="bg-card rounded-xl p-5 ring-1 ring-foreground/10">
                    <div className="mb-4 flex items-center gap-3">
                      <span className="bg-accent text-accent-foreground grid size-10 place-items-center rounded-full">
                        <Stethoscope className="size-5" />
                      </span>
                      <div>
                        <p className="font-semibold">{doctorLabel(doctor.full_name, doctor.title)}</p>
                        <p className="text-muted-foreground text-sm">{free} jam kosong</p>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 xl:grid-cols-6">
                      {doctorSlots.map((slot) => {
                        const time = slot.start.slice(11, 16);
                        if (!slot.available) {
                          return (
                            <span
                              key={slot.start}
                              aria-label={`${time}, sudah terisi`}
                              className="text-muted-foreground/50 bg-muted grid h-11 place-items-center rounded-lg text-sm tabular-nums line-through"
                            >
                              {time}
                            </span>
                          );
                        }
                        const selected =
                          selectedSlot?.doctor_id === slot.doctor_id && selectedSlot.start === slot.start;
                        return (
                          <Link
                            key={slot.start}
                            href={`/booking?tanggal=${date}&dokter=${slot.doctor_id}&jam=${time}#form-booking`}
                            aria-current={selected ? "true" : undefined}
                            className={cn(
                              "grid h-11 place-items-center rounded-lg border text-sm font-medium tabular-nums transition-colors",
                              selected
                                ? "bg-primary text-primary-foreground border-primary"
                                : "bg-background hover:border-primary hover:text-primary",
                            )}
                          >
                            {time}
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </section>
        </div>

        <aside id="form-booking" className="bg-card scroll-mt-20 rounded-xl p-5 ring-1 ring-foreground/10 lg:sticky lg:top-6">
          <h2 className="font-semibold">Data booking</h2>
          {selectedSlot && selectedDoctor ? (
            <div className="mt-4 space-y-4">
              <div className="bg-accent text-accent-foreground rounded-lg px-4 py-3 text-sm">
                <p className="font-semibold">{doctorLabel(selectedDoctor.full_name, selectedDoctor.title)}</p>
                <p className="tabular">
                  {dateLabel(date)}, {selectedSlot.start.slice(11, 16)} WIB
                </p>
              </div>
              <BookingForm
                doctorId={selectedDoctor.id}
                doctorName={doctorLabel(selectedDoctor.full_name, selectedDoctor.title)}
                date={date}
                time={selectedSlot.start.slice(11, 16)}
                services={services}
                prefill={prefill}
              />
            </div>
          ) : slotNotice ? (
            <p role="alert" className="border-destructive/30 bg-destructive/5 text-destructive mt-3 rounded-lg border px-3 py-2 text-sm">
              {slotNotice}
            </p>
          ) : (
            <p className="text-muted-foreground mt-2 text-sm">
              Pilih jam yang masih kosong. Form data hewan muncul di sini.
            </p>
          )}
        </aside>
      </div>
    </PageShell>
  );
}
