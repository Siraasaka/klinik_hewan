"use client";

import { useState } from "react";
import { CalendarDays, Clock, Stethoscope } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { DoctorOption, ServiceOption } from "@/lib/db/public-booking";
import type { Slot } from "@/lib/domain/scheduling";
import { cn } from "@/lib/utils";
import { BookingForm, type BookingPrefill } from "./forms";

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

/** Nama dokter tanpa gelar dobel ("drh. Sari" + title "drh."). */
export function doctorLabel(fullName: string, title: string | null): string {
  if (!title || fullName.toLowerCase().startsWith(title.toLowerCase())) return fullName;
  return `${title} ${fullName}`;
}

type Selection = { doctorId: string; time: string } | null;

/**
 * Pilih tanggal & jam sepenuhnya di browser: slot 14 hari sudah dihitung server
 * sekali, jadi klik tidak lagi menunggu render ulang. Tautan tetap berisi
 * `?tanggal=&jam=` agar bisa dibagikan dan jalan tanpa JavaScript; server action
 * memvalidasi ulang slot saat dikirim.
 */
export function BookingPicker({
  today,
  maxDate,
  days,
  slotsByDate,
  doctors,
  services,
  prefill,
  initialDate,
  initialSelection,
  dateNotice,
  slotNotice,
}: {
  today: string;
  maxDate: string;
  days: string[];
  slotsByDate: Record<string, Slot[]>;
  doctors: DoctorOption[];
  services: ServiceOption[];
  prefill?: BookingPrefill;
  initialDate: string;
  initialSelection: Selection;
  dateNotice: string | null;
  slotNotice: string | null;
}) {
  const [date, setDate] = useState(initialDate);
  const [selection, setSelection] = useState<Selection>(initialSelection);
  const [notice, setNotice] = useState(slotNotice);

  const slots = slotsByDate[date] ?? [];
  const availableCount = slots.filter((slot) => slot.available).length;
  const selectedDoctor = selection ? doctors.find((d) => d.id === selection.doctorId) : undefined;

  function syncUrl(href: string) {
    window.history.replaceState(null, "", href);
  }

  function pickDate(event: React.MouseEvent, day: string) {
    event.preventDefault();
    setDate(day);
    setSelection(null);
    setNotice(null);
    syncUrl(`/booking?tanggal=${day}`);
  }

  function pickSlot(event: React.MouseEvent, doctorId: string, time: string, href: string) {
    event.preventDefault();
    setSelection({ doctorId, time });
    setNotice(null);
    syncUrl(href);
    // Di HP form ada di bawah daftar jam: gulir ke sana.
    if (window.matchMedia("(max-width: 1023px)").matches) {
      document.getElementById("form-booking")?.scrollIntoView({ behavior: "smooth" });
    }
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-6">
        <section className="bg-card space-y-4 rounded-xl p-5 ring-1 ring-foreground/10">
          <h2 className="flex items-center gap-2 font-semibold">
            <CalendarDays className="text-primary size-5" />
            Pilih tanggal
          </h2>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
            {days.slice(0, 14).map((day, index) => {
              const d = new Date(`${day}T12:00:00+07:00`);
              const active = day === date;
              return (
                <a
                  key={day}
                  href={`/booking?tanggal=${day}`}
                  onClick={(event) => pickDate(event, day)}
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
                    {day === today ? "Hari ini" : dayFormat.format(d)}
                  </span>
                  <span className="tabular font-semibold">{dateNumFormat.format(d)}</span>
                </a>
              );
            })}
          </div>
          <details>
            <summary className="text-primary cursor-pointer text-sm font-medium">Tanggal lain</summary>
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
                      const selected = selection?.doctorId === slot.doctor_id && selection.time === time;
                      const href = `/booking?tanggal=${date}&dokter=${slot.doctor_id}&jam=${time}#form-booking`;
                      return (
                        <a
                          key={slot.start}
                          href={href}
                          onClick={(event) => pickSlot(event, slot.doctor_id, time, href)}
                          aria-current={selected ? "true" : undefined}
                          className={cn(
                            "grid h-11 place-items-center rounded-lg border text-sm font-medium tabular-nums transition-colors",
                            selected
                              ? "bg-primary text-primary-foreground border-primary"
                              : "bg-background hover:border-primary hover:text-primary",
                          )}
                        >
                          {time}
                        </a>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </section>
      </div>

      <aside
        id="form-booking"
        className="bg-card scroll-mt-20 rounded-xl p-5 ring-1 ring-foreground/10 lg:sticky lg:top-6"
      >
        <h2 className="font-semibold">Data booking</h2>
        {selection && selectedDoctor ? (
          <div className="mt-4 space-y-4">
            <div className="bg-accent text-accent-foreground rounded-lg px-4 py-3 text-sm">
              <p className="font-semibold">{doctorLabel(selectedDoctor.full_name, selectedDoctor.title)}</p>
              <p className="tabular">
                {dateLabel(date)}, {selection.time} WIB
              </p>
            </div>
            <BookingForm
              doctorId={selectedDoctor.id}
              doctorName={doctorLabel(selectedDoctor.full_name, selectedDoctor.title)}
              date={date}
              time={selection.time}
              services={services}
              prefill={prefill}
            />
          </div>
        ) : notice ? (
          <p
            role="alert"
            className="border-destructive/30 bg-destructive/5 text-destructive mt-3 rounded-lg border px-3 py-2 text-sm"
          >
            {notice}
          </p>
        ) : (
          <p className="text-muted-foreground mt-2 text-sm">
            Pilih jam yang masih kosong. Form data hewan muncul di sini.
          </p>
        )}
      </aside>
    </div>
  );
}
