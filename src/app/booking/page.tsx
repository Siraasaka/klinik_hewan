import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { CalendarDays, Clock, PawPrint, Stethoscope } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { BookingForm } from "./forms";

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

function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex h-16 w-full max-w-4xl items-center justify-between px-6">
        <Link href="/" className="flex items-center gap-2">
          <span className="bg-primary text-primary-foreground grid size-8 place-items-center rounded-lg">
            <PawPrint className="size-4" />
          </span>
          <span className="font-heading font-semibold">Klinik Hewan</span>
        </Link>
        <span className="text-muted-foreground rounded-full border px-2.5 py-1 text-xs">
          Booking online
        </span>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 space-y-6 px-4 py-8 sm:px-6">
        {children}
      </main>

      <footer className="text-muted-foreground mx-auto w-full max-w-4xl px-6 py-6 text-xs">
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

  return (
    <PageShell>
      <div>
        <h1 className="font-heading text-3xl font-semibold">Booking dokter hewan</h1>
        <p className="text-muted-foreground mt-2 max-w-2xl">
          Pilih tanggal dan jam praktik, lalu isi data hewan. Tidak perlu membuat
          akun — resepsionis mengonfirmasi lewat WhatsApp.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarDays className="size-4" />
            Pilih tanggal
          </CardTitle>
          <CardDescription>
            Slot tersedia untuk {BOOKING_WINDOW_DAYS} hari ke depan.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <form method="get" className="flex flex-wrap items-end gap-2">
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
            <Button type="submit" variant="secondary">
              Lihat slot
            </Button>
            {date !== today && (
              <Button variant="ghost" asChild>
                <Link href="/booking">Hari ini</Link>
              </Button>
            )}
          </form>

          <p className="text-sm font-medium">{dateLabel(date)}</p>
          {dateNotice && <p className="text-destructive text-xs">{dateNotice}</p>}
          {availableCount === 0 && (
            <p className="text-muted-foreground text-sm">
              Tidak ada slot kosong pada tanggal ini. Coba tanggal lain.
            </p>
          )}
        </CardContent>
      </Card>

      {doctors.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center">
            <Stethoscope className="text-muted-foreground mx-auto size-8" />
            <p className="mt-3 font-medium">Belum ada dokter aktif</p>
            <p className="text-muted-foreground mt-1 text-sm">
              Hubungi klinik lewat WhatsApp untuk membuat jadwal.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {doctors.map((doctor) => {
            const doctorSlots = slots.filter((slot) => slot.doctor_id === doctor.id);
            return (
              <Card key={doctor.id}>
                <CardHeader>
                  <CardTitle className="text-base">
                    {doctor.full_name}
                    {doctor.title ? (
                      <span className="text-muted-foreground ml-1 text-sm font-normal">
                        {doctor.title}
                      </span>
                    ) : null}
                  </CardTitle>
                  <CardDescription>
                    {doctorSlots.length === 0
                      ? "Tidak praktik pada tanggal ini."
                      : `${doctorSlots.filter((slot) => slot.available).length} slot kosong`}
                  </CardDescription>
                </CardHeader>
                {doctorSlots.length > 0 && (
                  <CardContent>
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                      {doctorSlots.map((slot) => {
                        const time = slot.start.slice(11, 16);
                        if (!slot.available) {
                          return (
                            <span
                              key={slot.start}
                              className="text-muted-foreground/60 rounded-lg border border-dashed px-2 py-1.5 text-center text-sm line-through"
                            >
                              {time}
                            </span>
                          );
                        }

                        const selected =
                          selectedSlot?.doctor_id === slot.doctor_id &&
                          selectedSlot.start === slot.start;

                        return (
                          <Link
                            key={slot.start}
                            href={`/booking?tanggal=${date}&dokter=${slot.doctor_id}&jam=${time}`}
                            className={
                              selected
                                ? "bg-primary text-primary-foreground rounded-lg px-2 py-1.5 text-center text-sm font-medium"
                                : "hover:border-primary hover:text-primary rounded-lg border px-2 py-1.5 text-center text-sm tabular-nums"
                            }
                          >
                            {time}
                          </Link>
                        );
                      })}
                    </div>
                  </CardContent>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Card id="form-booking" className="scroll-mt-20">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="size-4" />
            Data booking
          </CardTitle>
          <CardDescription>
            {selectedSlot && selectedDoctor
              ? `${dateLabel(date)} · ${selectedSlot.start.slice(11, 16)} WIB`
              : "Pilih salah satu slot di atas untuk mengisi form."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {selectedSlot && selectedDoctor ? (
            <BookingForm
              doctorId={selectedDoctor.id}
              doctorName={selectedDoctor.full_name}
              date={date}
              time={selectedSlot.start.slice(11, 16)}
              services={services}
            />
          ) : (
            <p className="text-muted-foreground text-sm">
              {slotNotice ?? "Slot yang dipilih tidak tersedia lagi. Silakan pilih ulang."}
            </p>
          )}
        </CardContent>
      </Card>
    </PageShell>
  );
}
