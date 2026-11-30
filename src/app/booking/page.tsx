import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { ArrowLeft, PawPrint } from "lucide-react";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  listDoctors,
  listPublicBookedSlotsRange,
  listPublicSchedule,
  listPublicTimeOff,
  listServices,
} from "@/lib/db/public-booking";
import {
  addDays,
  assertBookableDate,
  blockPastSlots,
  BOOKING_WINDOW_DAYS,
  generateSlots,
  SchedulingError,
  todayWib,
  type Slot,
} from "@/lib/domain/scheduling";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { getSession, hasAuthCookie } from "@/lib/auth/session";
import { getOwnerWithPets } from "@/lib/db/patients";
import type { BookingPrefill } from "./forms";
import { BookingPicker } from "./picker";
import { BackLink } from "@/components/back-link";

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

function PageShell({ children, home = "/" }: { children: React.ReactNode; home?: string }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 md:px-6">
        <Link href={home} className="flex items-center gap-2">
          <span className="bg-primary text-primary-foreground grid size-8 place-items-center rounded-lg">
            <PawPrint className="size-4" />
          </span>
          <span className="font-heading font-semibold">Klinik Hewan</span>
        </Link>
        <BackLink
          href={home}
          className="text-muted-foreground hover:text-foreground flex items-center gap-1.5 text-sm"
        >
          <ArrowLeft className="size-4" />
          Kembali
        </BackLink>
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

  // 14 hari ke depan (+ tanggal pilihan bila di luar itu) dihitung sekali; pilih
  // tanggal/jam terjadi di browser tanpa render ulang server.
  const days = Array.from({ length: 14 }, (_, index) => addDays(today, index));
  if (!days.includes(date)) days.push(date);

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
      listPublicBookedSlotsRange(days[0], days.reduce((a, b) => (a > b ? a : b))),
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

  const slotsByDate: Record<string, Slot[]> = {};
  try {
    const rules = schedule.map((row) => ({ ...row, active: true }));
    const busy = occupied.map((row) => ({
      doctor_id: row.doctor_id,
      start: row.scheduled_at,
      end: row.scheduled_end_at,
    }));
    for (const day of days) {
      slotsByDate[day] = blockPastSlots(generateSlots({ date: day, rules, timeOff, occupied: busy }));
    }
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

  const initialSlot =
    dokter && jam
      ? slotsByDate[date].find((slot) => slot.doctor_id === dokter && slot.start.slice(11, 16) === jam)
      : undefined;
  const slotNotice =
    dokter && jam && !initialSlot?.available ? "Jam tersebut tidak tersedia. Silakan pilih jam lain." : null;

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
    <PageShell home={prefill ? "/portal/booking" : "/"}>
      <div>
        <h1 className="font-heading text-3xl font-semibold tracking-tight">Booking jadwal</h1>
        <p className="text-muted-foreground mt-2 max-w-xl">
          {prefill
            ? "Pilih tanggal dan jam. Data kamu dan hewanmu sudah terisi dari akun."
            : "Pilih tanggal dan jam, lalu isi data hewan. Tidak perlu akun. Resepsionis mengonfirmasi lewat WhatsApp."}
        </p>
      </div>

      <BookingPicker
        today={today}
        maxDate={maxDate}
        days={days}
        slotsByDate={slotsByDate}
        doctors={doctors}
        services={services}
        prefill={prefill}
        initialDate={date}
        initialSelection={initialSlot?.available && dokter && jam ? { doctorId: dokter, time: jam } : null}
        dateNotice={dateNotice}
        slotNotice={slotNotice}
      />
    </PageShell>
  );
}
