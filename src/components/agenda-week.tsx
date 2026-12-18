"use client";

import Link from "next/link";
import { useState, useTransition, type CSSProperties } from "react";
import { Check, ChevronLeft, ChevronRight, Flag, Plus, Stethoscope } from "lucide-react";
import { loadAgendaWeekAction } from "@/app/admin/agenda-actions";
import { BookingSheet } from "@/app/admin/booking-sheet";
import type { BookingEdit, BookingOptions } from "@/app/admin/antrean/forms";
import { VisitDetailSheet } from "@/app/admin/visit-detail-sheet";
import { Button } from "@/components/ui/button";
import type { AgendaRow } from "@/lib/db/agenda";
import { agendaState, textOn, weekStart } from "@/lib/domain/agenda";
import { addDays, weekdayOfDate } from "@/lib/domain/scheduling";
import type { ServiceCategory } from "@/lib/domain/service";
import { cn } from "@/lib/utils";

const TIME = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
const DAY = new Intl.DateTimeFormat("id-ID", { day: "numeric", timeZone: "UTC" });
const MONTH = new Intl.DateTimeFormat("id-ID", { month: "long", timeZone: "UTC" });
const WEEKDAY = new Intl.DateTimeFormat("id-ID", { weekday: "short", timeZone: "UTC" });
const DATE = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const utc = (date: string) => new Date(`${date}T00:00:00Z`);

function hrefFor(row: AgendaRow, canOpenVisit: boolean): string {
  return canOpenVisit ? `/admin/pemeriksaan/${row.id}` : "/admin/antrean";
}

function editOf(row: AgendaRow, options: BookingOptions): BookingEdit {
  const owner = options.owners.find(
    (entry) => entry.pet_name === row.pet_name && entry.client_name === row.client_name,
  );
  const service = options.services.find((entry) => entry.name === row.service_name);
  const doctor = options.doctors.find((entry) => entry.full_name === row.doctor_name);
  return {
    id: row.id,
    petId: owner?.pet_id ?? "",
    serviceId: service?.id ?? null,
    doctorId: doctor?.id ?? null,
    scheduledAt: row.agenda_at,
    chiefComplaint: null,
  };
}

function VisitBox({
  row,
  color,
  full,
  canOpenVisit,
  onOpen,
}: {
  row: AgendaRow;
  color: string;
  full?: boolean;
  canOpenVisit: boolean;
  onOpen?: () => void;
}) {
  const state = agendaState(row.status);
  const solid = state !== "booking";
  const here = state === "datang";
  const style = { "--c": color, "--t": textOn(color) } as CSSProperties;
  const icon = row.inpatient ? (
    <Flag className="size-full" aria-label="Rawat inap" />
  ) : state === "selesai" ? (
    <Check className="size-full" aria-label="Selesai" />
  ) : here ? (
    <span
      aria-label="Di klinik"
      className="grid size-full place-items-center rounded-full bg-white font-black text-[var(--c)] leading-none"
    >
      !
    </span>
  ) : null;
  const time = TIME.format(new Date(row.agenda_at));
  const meta = [row.species, row.client_name, row.doctor_name].filter(Boolean).join(" · ");
  const title = `${row.pet_name} · ${row.service_name ?? "Tanpa layanan"} · ${meta}`;
  const className = cn(
    "relative z-10 block w-full rounded-[10px] border-2 border-[var(--c)] text-left transition-transform active:scale-[0.98]",
    solid ? "bg-[var(--c)] text-[var(--t)]" : "bg-card hover:bg-muted/50",
    here && "-translate-y-px shadow-[0_8px_18px_-6px_color-mix(in_oklab,var(--c)_70%,transparent)]",
    full ? "grid grid-cols-[3rem_minmax(0,1fr)] gap-x-2.5 px-3 py-2.5 pr-10" : "px-2 py-1.5 pr-5 text-xs leading-snug",
  );
  const body = (
    <>
      {full ? (
        <>
          <span className="row-span-2 pt-px text-sm font-semibold tabular-nums opacity-80">{time}</span>
          <span className="truncate font-semibold">{row.pet_name}</span>
          <span className="truncate text-xs opacity-75">{meta}</span>
        </>
      ) : (
        <>
          <b className="block truncate font-semibold">{row.pet_name}</b>
          <span className="block tabular-nums opacity-75">{time}</span>
        </>
      )}
      {here && (
        <span
          className={cn(
            "mt-1 flex w-fit max-w-full items-center gap-1 truncate rounded-full bg-white px-2 py-px text-[11px] font-semibold text-[var(--c)]",
            full && "col-start-2",
          )}
        >
          <Stethoscope className="size-3" />
          Di klinik
        </span>
      )}
      {icon && (
        <span
          className={cn(
            "absolute [&_svg]:stroke-[2.5]",
            full ? "top-1/2 right-3 size-5 -translate-y-1/2" : "top-1.5 right-1.5 size-4",
            here && (full ? "text-sm" : "text-[11px]"),
          )}
        >
          {icon}
        </span>
      )}
    </>
  );

  if (onOpen) {
    return (
      <button type="button" onClick={onOpen} style={style} title={title} className={className}>
        {body}
      </button>
    );
  }

  return (
    <Link href={hrefFor(row, canOpenVisit)} style={style} title={title} className={className}>
      {body}
    </Link>
  );
}

function Legend() {
  return (
    <div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs">
      <span className="inline-flex items-center gap-1.5">
        <i className="border-foreground bg-card size-3.5 rounded border-2" />
        Booking
      </span>
      <span className="inline-flex items-center gap-1.5">
        <i className="bg-foreground grid size-3.5 place-items-center rounded text-[9px] font-black text-white">!</i>
        Di klinik
      </span>
      <span className="inline-flex items-center gap-1.5">
        <Check className="size-4" />
        Selesai
      </span>
      <span className="inline-flex items-center gap-1.5">
        <Flag className="size-4" />
        Rawat inap
      </span>
    </div>
  );
}

export function AgendaWeek({
  rows: initialRows,
  monday: initialMonday,
  selected: initialSelected,
  today,
  colors,
  closedWeekdays,
  canOpenVisit,
  canBook,
  bookingOptions,
}: {
  rows: AgendaRow[];
  monday: string;
  selected: string;
  today: string;
  colors: Record<ServiceCategory, string>;
  closedWeekdays: number[];
  canOpenVisit: boolean;
  canBook: boolean;
  bookingOptions: BookingOptions;
}) {
  const [monday, setMonday] = useState(initialMonday);
  const [selected, setSelected] = useState(initialSelected);
  const [rows, setRows] = useState(initialRows);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const [bookingDate, setBookingDate] = useState<string | null>(null);
  const [bookingWarning, setBookingWarning] = useState<string | null>(null);
  const [detailRow, setDetailRow] = useState<AgendaRow | null>(null);
  const [editVisit, setEditVisit] = useState<BookingEdit | null>(null);

  const selectDay = (date: string) => {
    setSelected(date);
    setBookingWarning(null);
  };

  const load = (nextMonday: string) => {
    startTransition(async () => {
      try {
        setRows(await loadAgendaWeekAction(nextMonday));
        setFailed(false);
      } catch {
        setFailed(true);
      }
    });
  };

  const shiftWeek = (weeks: number) => {
    const nextMonday = addDays(monday, weeks * 7);
    setMonday(nextMonday);
    setSelected(addDays(selected, weeks * 7));
    setBookingWarning(null);
    load(nextMonday);
  };

  const goToday = () => {
    const nextMonday = weekStart(today);
    setSelected(today);
    setBookingWarning(null);
    if (nextMonday === monday) return;
    setMonday(nextMonday);
    load(nextMonday);
  };

  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const byDay = new Map(days.map((d) => [d, rows.filter((r) => r.agenda_date === d)]));
  const colorOf = (row: AgendaRow) => colors[row.service_category ?? "lainnya"];
  const closed = (d: string) => closedWeekdays.includes(weekdayOfDate(d));
  const todayCount = byDay.get(today)?.length;
  const selectedRows = byDay.get(selected) ?? [];
  const openDetail = (row: AgendaRow) => {
    setDetailRow(row);
    setEditVisit(editOf(row, bookingOptions));
  };
  const openBooking = (date: string) => {
    if (date < today) {
      setBookingWarning(
        "Tidak bisa menambah booking untuk tanggal yang sudah lewat. Pilih tanggal hari ini atau setelahnya.",
      );
      return;
    }
    setBookingWarning(null);
    setEditVisit(null);
    setBookingDate(date);
  };
  const isBooking = (row: AgendaRow) => agendaState(row.status) === "booking";

  return (
    <section className="space-y-4" aria-busy={pending}>
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0">
          <h1 className="font-heading text-xl font-semibold md:text-2xl">{DATE.format(utc(today))}</h1>
          <p className="text-muted-foreground text-sm">
            {todayCount !== undefined ? `Hari ini ${todayCount} pasien, minggu ini ${rows.length}` : `${rows.length} pasien minggu ini`}
          </p>
        </div>
        <div className="ml-auto flex gap-1.5">
          <Button variant="outline" size="icon" onClick={() => shiftWeek(-1)} disabled={pending} aria-label="Minggu lalu">
            <ChevronLeft className="size-4" />
          </Button>
          <Button variant="outline" onClick={goToday} disabled={pending}>
            Hari ini
          </Button>
          <Button variant="outline" size="icon" onClick={() => shiftWeek(1)} disabled={pending} aria-label="Minggu depan">
            <ChevronRight className="size-4" />
          </Button>
          <Button asChild>
            <Link href="/admin/antrean" aria-label="Tambah kunjungan">
              <Plus className="size-4" />
              <span className="hidden sm:inline">Kunjungan</span>
            </Link>
          </Button>
        </div>
      </div>

      {bookingWarning && (
        <div
          role="alert"
          className="bg-destructive/10 text-destructive flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm"
        >
          <span>{bookingWarning}</span>
          <Button size="sm" variant="outline" onClick={() => setBookingWarning(null)}>
            Tutup
          </Button>
        </div>
      )}

      <Legend />

      {pending && (
        <p role="status" className="text-muted-foreground text-xs">
          Memuat agenda minggu ini…
        </p>
      )}

      {failed && (
        <div
          role="alert"
          className="bg-destructive/10 text-destructive flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm"
        >
          <span>Gagal memuat agenda minggu ini.</span>
          <Button size="sm" variant="outline" disabled={pending} onClick={() => load(monday)}>
            Coba lagi
          </Button>
        </div>
      )}

      { }
      <div className="space-y-3 md:hidden">
        <nav className="grid grid-cols-7 gap-1" aria-label="Pilih hari">
          {days.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => selectDay(d)}
              aria-current={d === selected ? "date" : undefined}
              className={cn(
                "bg-card cursor-pointer rounded-[10px] border px-0.5 py-1.5 text-center",
                d === selected && "bg-foreground text-background border-foreground",
              )}
            >
              <span className="block text-[11px] opacity-70">{WEEKDAY.format(utc(d))}</span>
              <span className={cn("font-heading block text-base font-semibold", d === today && d !== selected && "text-primary")}>
                {DAY.format(utc(d))}
              </span>
              <span className="block text-[11px] tabular-nums opacity-70">
                {byDay.get(d)!.length || (closed(d) ? "Tutup" : "0")}
              </span>
            </button>
          ))}
        </nav>
        {selectedRows.length === 0 ? (
          <p className="text-muted-foreground bg-card rounded-xl border py-8 text-center text-sm">
            {closed(selected) ? "Klinik tutup." : "Belum ada pasien."}
          </p>
        ) : (
          <div className="space-y-2">
            {selectedRows.map((row) => (
              <VisitBox
                key={row.id}
                row={row}
                color={colorOf(row)}
                full
                canOpenVisit={canOpenVisit}
                onOpen={isBooking(row) ? () => openDetail(row) : undefined}
              />
            ))}
          </div>
        )}
        {canBook && (
          <button
            type="button"
            onClick={() => openBooking(selected)}
            className="text-muted-foreground hover:bg-muted/50 w-full rounded-xl border border-dashed py-3 text-center text-sm font-medium"
          >
            Tambah booking
          </button>
        )}
      </div>

      { }
      <div className="hidden grid-cols-7 gap-2 md:grid">
        {days.map((d) => {
          const list = byDay.get(d)!;
          const isClosed = closed(d) && list.length === 0;
          return (
            <div
              key={d}
              className={cn(
                "bg-card relative min-h-[420px] min-w-0 rounded-xl border p-2",
                d === today && "border-primary ring-primary ring-1",
                isClosed && "bg-muted",
              )}
            >
              {canBook && !closed(d) && (
                <button
                  type="button"
                  onClick={() => openBooking(d)}
                  aria-label={`Tambah booking ${DAY.format(utc(d))} ${MONTH.format(utc(d))}`}
                  className="absolute inset-0 rounded-xl"
                />
              )}
              <button
                type="button"
                onClick={() => selectDay(d)}
                className="relative z-10 flex w-full items-baseline gap-1.5 px-1 pb-2 text-left"
              >
                <span className={cn("font-heading text-xl font-semibold", d === today && "text-primary")}>
                  {DAY.format(utc(d))}
                </span>
                <span className="text-muted-foreground text-xs">{WEEKDAY.format(utc(d))}</span>
                {list.length > 0 && (
                  <span className="bg-muted ml-auto rounded-full px-1.5 text-[11px] font-semibold tabular-nums">
                    {list.length}
                  </span>
                )}
              </button>
              {isClosed ? (
                <p className="text-muted-foreground relative z-10 px-1 text-xs">Tutup</p>
              ) : (
                <div className="space-y-1.5">
                  {list.map((row) => (
                    <VisitBox
                      key={row.id}
                      row={row}
                      color={colorOf(row)}
                      canOpenVisit={canOpenVisit}
                      onOpen={isBooking(row) ? () => openDetail(row) : undefined}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {detailRow && (
        <VisitDetailSheet
          open
          onOpenChange={(next) => {
            if (!next) {
              setDetailRow(null);
              setEditVisit(null);
            }
          }}
          row={detailRow}
          booking={canBook && editVisit ? { ...bookingOptions, editVisit } : undefined}
          canOpenVisit={canOpenVisit}
          onChanged={() => load(monday)}
        />
      )}

      <BookingSheet
        open={bookingDate !== null}
        onOpenChange={(next) => {
          if (!next) setBookingDate(null);
        }}
        booking={{ ...bookingOptions, defaultDate: bookingDate ?? today }}
        onSaved={() => load(monday)}
      />
    </section>
  );
}
