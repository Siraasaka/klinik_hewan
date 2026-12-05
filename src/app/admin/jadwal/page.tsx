import Link from "next/link";
import { connection } from "next/server";
import { CalendarClock, CalendarOff, Clock, ExternalLink } from "lucide-react";
import { FormSheet } from "@/components/form-sheet";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireStaff } from "@/lib/auth/session";
import { listDoctors } from "@/lib/db/public-booking";
import { listScheduleRules, listTimeOff, type ScheduleRow } from "@/lib/db/scheduling";
import { WEEKDAY_LABEL, todayWib, weekdayOfDate } from "@/lib/domain/scheduling";
import { cn } from "@/lib/utils";
import { DeleteTimeOffButton, ScheduleForm, TimeOffForm, ToggleScheduleButton } from "./forms";

export const instant = false;

const TABS = [
  { key: "praktik", label: "Jadwal praktik" },
  { key: "libur", label: "Libur & cuti" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

/** Urutan kolom Senin–Minggu (0 = Minggu). */
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

const dateTimeFormat = new Intl.DateTimeFormat("id-ID", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

const longDateFormat = new Intl.DateTimeFormat("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

function formatMoment(value: string): string {
  return dateTimeFormat.format(new Date(value));
}

function doctorName(name: string | undefined): string {
  return name ?? "Dokter tidak dikenal";
}

function initials(name: string): string {
  return (
    name
      .replace(/^drh\.\s*/i, "")
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "DR"
  );
}

function shiftHours(rule: ScheduleRow): number {
  const [startHour, startMinute] = rule.start_time.split(":").map(Number);
  const [endHour, endMinute] = rule.end_time.split(":").map(Number);
  return (endHour * 60 + endMinute - startHour * 60 - startMinute) / 60;
}

function hourLabel(hours: number): string {
  return Number.isInteger(hours) ? String(hours) : hours.toFixed(1);
}

function timeRange(rules: ScheduleRow[]): string {
  return rules.map((rule) => `${rule.start_time}–${rule.end_time}`).join(", ");
}

type DoctorRow = {
  id: string;
  name: string;
  activeByDay: Map<number, ScheduleRow[]>;
  inactive: ScheduleRow[];
  days: number;
  hours: number;
};

function groupByDoctor(rules: ScheduleRow[], names: Map<string, string>): DoctorRow[] {
  return [...new Set(rules.map((rule) => rule.staff_id))].map((staffId) => {
    const all = rules.filter((rule) => rule.staff_id === staffId);
    const activeByDay = new Map<number, ScheduleRow[]>();

    for (const rule of all) {
      if (!rule.active) continue;
      activeByDay.set(rule.weekday, [...(activeByDay.get(rule.weekday) ?? []), rule]);
    }

    const activeRules = [...activeByDay.values()].flat();
    return {
      id: staffId,
      name: doctorName(names.get(staffId)),
      activeByDay,
      inactive: all.filter((rule) => !rule.active),
      days: activeByDay.size,
      hours: activeRules.reduce((total, rule) => total + shiftHours(rule), 0),
    };
  });
}

function ShiftChips({ rules, canManage }: { rules: ScheduleRow[]; canManage: boolean }) {
  if (rules.length === 0) {
    return <span className="text-muted-foreground text-xs">Libur</span>;
  }

  return (
    <div className="flex flex-col gap-1">
      {rules.map((rule) => (
        <div key={rule.id} className="flex flex-col items-start gap-0.5">
          <span className="bg-accent text-accent-foreground border-primary/15 inline-flex w-fit flex-col rounded-lg border px-2 py-1 text-xs">
            <span className="tabular font-medium">
              {rule.start_time}–{rule.end_time}
            </span>
            <span className="text-[10px] opacity-75">slot {rule.slot_minutes} mnt</span>
          </span>
          {canManage && (
            <ToggleScheduleButton
              id={rule.id}
              active={rule.active}
              label={`Nonaktifkan jadwal ${WEEKDAY_LABEL[rule.weekday]} ${rule.start_time}–${rule.end_time}`}
              compact
            />
          )}
        </div>
      ))}
    </div>
  );
}

export default async function JadwalPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  await connection();
  const staff = await requireStaff();
  const { tab: rawTab } = await searchParams;
  const tab: TabKey = TABS.some((item) => item.key === rawTab)
    ? (rawTab as TabKey)
    : "praktik";

  const [doctors, rules, timeOff] = await Promise.all([
    listDoctors(),
    listScheduleRules(),
    listTimeOff(),
  ]);

  const canManage = staff.role === "admin";
  const names = new Map(doctors.map((doctor) => [doctor.id, doctor.full_name]));
  const doctorRows = groupByDoctor(rules, names);
  const inactiveRows = doctorRows.flatMap((row) =>
    row.inactive.map((rule) => ({ doctor: row, rule })),
  );

  const today = todayWib();
  const todayWeekday = weekdayOfDate(today);
  const todayDoctors = doctorRows.filter((row) => row.activeByDay.has(todayWeekday));
  const todayLabel = longDateFormat.format(new Date(`${today}T12:00:00+07:00`));

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5">
      <PageHeader
        title="Jadwal"
        description="Jam praktik dan libur dokter. Perubahan di sini langsung memengaruhi halaman booking publik."
      >
        <Button asChild variant="outline">
          <Link href="/booking" target="_blank" rel="noreferrer">
            <ExternalLink className="size-4" />
            Booking publik
          </Link>
        </Button>
        {canManage &&
          (tab === "libur" ? (
            <FormSheet label="Blokir jam libur" icon={<CalendarOff className="size-4" />}>
              <TimeOffForm doctors={doctors} />
            </FormSheet>
          ) : (
            <FormSheet label="Tambah jam praktik">
              <ScheduleForm doctors={doctors} />
            </FormSheet>
          ))}
      </PageHeader>

      <nav aria-label="Bagian jadwal">
        <div className="bg-muted inline-flex gap-1 rounded-xl p-1">
          {TABS.map(({ key, label }) => (
            <Link
              key={key}
              href={`/admin/jadwal?tab=${key}`}
              aria-current={tab === key ? "page" : undefined}
              className={cn(
                "flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-4 text-sm font-medium whitespace-nowrap transition-colors",
                tab === key
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
              {key === "libur" && timeOff.length > 0 && (
                <Badge variant="secondary">{timeOff.length}</Badge>
              )}
            </Link>
          ))}
        </div>
      </nav>

      {tab === "praktik" ? (
        <div className="space-y-5">
          <Card className="border-primary/30 bg-accent/50 flex-row flex-wrap items-start gap-4 px-4 py-4">
            <span className="bg-card text-primary grid size-10 shrink-0 place-items-center rounded-xl">
              <Clock className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="font-heading text-base font-semibold">Hari ini</p>
              <p className="text-muted-foreground text-xs">{todayLabel}</p>
              {todayDoctors.length === 0 ? (
                <p className="text-muted-foreground mt-2 text-sm">
                  Tidak ada dokter praktik hari ini.
                </p>
              ) : (
                <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5">
                  {todayDoctors.map((row) => (
                    <p key={row.id} className="text-sm">
                      <span className="font-medium">{row.name}</span>{" "}
                      <span className="text-accent-foreground tabular">
                        {timeRange(row.activeByDay.get(todayWeekday) ?? [])}
                      </span>
                    </p>
                  ))}
                </div>
              )}
            </div>
          </Card>

          <Card className="gap-0 py-0">
            <CardHeader className="px-5 py-4">
              <CardTitle className="flex items-center gap-2 text-base">
                <CalendarClock className="size-4" />
                Jadwal mingguan
              </CardTitle>
              <CardDescription>Template jam praktik yang muncul di halaman booking.</CardDescription>
            </CardHeader>

            {doctorRows.length === 0 ? (
              <p className="text-muted-foreground border-t px-5 py-8 text-center text-sm">
                Belum ada jadwal dokter.
              </p>
            ) : (
              <>
                {/* Desktop: dokter × hari. */}
                <div className="hidden overflow-x-auto border-t md:block">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-muted-foreground bg-muted/40 border-b text-left text-[11px] tracking-wide uppercase">
                        <th className="w-56 px-5 py-2.5 font-medium">Dokter</th>
                        {WEEK_ORDER.map((day) => (
                          <th
                            key={day}
                            className={cn(
                              "px-3 py-2.5 font-medium",
                              day === todayWeekday && "bg-accent/70 text-accent-foreground",
                            )}
                          >
                            {WEEKDAY_LABEL[day]}
                            {day === todayWeekday && (
                              <span className="block text-[10px] font-normal tracking-normal normal-case">
                                hari ini
                              </span>
                            )}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {doctorRows.map((row) => (
                        <tr key={row.id} className="border-b last:border-0">
                          <td className="px-5 py-3">
                            <div className="flex items-center gap-2.5">
                              <span className="bg-secondary text-secondary-foreground grid size-8 shrink-0 place-items-center rounded-lg text-[11px] font-semibold">
                                {initials(row.name)}
                              </span>
                              <div className="min-w-0">
                                <p className="font-medium">{row.name}</p>
                                <p className="text-muted-foreground text-xs">
                                  {row.days} hari · {hourLabel(row.hours)} jam
                                </p>
                              </div>
                            </div>
                          </td>
                          {WEEK_ORDER.map((day) => (
                            <td
                              key={day}
                              className={cn(
                                "px-3 py-3 align-top",
                                day === todayWeekday && "bg-accent/40",
                              )}
                            >
                              <ShiftChips rules={row.activeByDay.get(day) ?? []} canManage={canManage} />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile: daftar per hari, bukan tabel yang terpotong. */}
                <div className="border-t md:hidden">
                  {WEEK_ORDER.map((day) => {
                    const entries = doctorRows
                      .map((row) => ({ row, rules: row.activeByDay.get(day) ?? [] }))
                      .filter((entry) => entry.rules.length > 0);

                    return (
                      <div
                        key={day}
                        className={cn(
                          "border-b px-5 py-3 last:border-0",
                          day === todayWeekday && "bg-accent/40",
                        )}
                      >
                        <p className="text-muted-foreground mb-1.5 text-[11px] font-semibold tracking-wider uppercase">
                          {WEEKDAY_LABEL[day]}
                          {day === todayWeekday ? " · Hari ini" : ""}
                        </p>
                        {entries.length === 0 ? (
                          <p className="text-muted-foreground text-xs">
                            Tidak ada jadwal praktik.
                          </p>
                        ) : (
                          entries.map(({ row, rules: dayRules }) => (
                            <div key={row.id} className="py-0.5 text-sm">
                              <div className="flex items-baseline justify-between gap-3">
                                <span>{row.name}</span>
                                <span className="text-accent-foreground tabular font-medium whitespace-nowrap">
                                  {timeRange(dayRules)}
                                </span>
                              </div>
                              {canManage && (
                                <div className="mt-1 flex flex-wrap gap-1">
                                  {dayRules.map((rule) => (
                                    <ToggleScheduleButton
                                      key={rule.id}
                                      id={rule.id}
                                      active={rule.active}
                                      label={
                                        dayRules.length > 1
                                          ? `Nonaktifkan ${rule.start_time}–${rule.end_time}`
                                          : "Nonaktifkan"
                                      }
                                    />
                                  ))}
                                </div>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </Card>

          {inactiveRows.length > 0 && (
            <Card className="gap-0 py-0">
              <CardHeader className="px-5 py-4">
                <CardTitle className="flex items-center gap-2 text-base">
                  <CalendarOff className="size-4" />
                  Jadwal nonaktif
                </CardTitle>
                <CardDescription>
                  Disembunyikan dari halaman booking. Aktifkan lagi bila dokter kembali praktik.
                </CardDescription>
              </CardHeader>
              <ul className="border-t">
                {inactiveRows.map(({ doctor, rule }) => (
                  <li
                    key={rule.id}
                    className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b px-5 py-2.5 text-sm last:border-0"
                  >
                    <span className="font-medium">{doctor.name}</span>
                    <span className="text-muted-foreground tabular">
                      {WEEKDAY_LABEL[rule.weekday]} · {rule.start_time}–{rule.end_time}
                    </span>
                    <Badge variant="outline">Nonaktif</Badge>
                    {canManage && (
                      <span className="ml-auto">
                        <ToggleScheduleButton id={rule.id} active={rule.active} label="Aktifkan" />
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      ) : (
        <Card className="gap-0 py-0">
          <CardHeader className="px-5 py-4">
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarOff className="size-4" />
              Libur mendatang
            </CardTitle>
            <CardDescription>
              {timeOff.length === 0
                ? "Tidak ada jam libur mendatang."
                : `${timeOff.length} jadwal libur · waktu WIB`}
            </CardDescription>
          </CardHeader>

          <div className="bg-accent text-accent-foreground mx-5 mb-4 flex items-start gap-2 rounded-lg px-3 py-2 text-xs">
            <CalendarOff className="mt-0.5 size-3.5 shrink-0" />
            Slot yang bertumpuk dengan jam libur otomatis diblokir di halaman booking publik.
          </div>

          {timeOff.length === 0 ? (
            <p className="text-muted-foreground border-t px-5 py-8 text-center text-sm">
              Blokir jam libur lewat tombol di atas bila dokter cuti atau ada acara.
            </p>
          ) : (
            <ul className="border-t">
              {timeOff.map((row) => (
                <li
                  key={row.id}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b px-5 py-3 last:border-0"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">
                      {doctorName(names.get(row.staff_id))}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {row.reason ?? "Tanpa alasan"}
                    </p>
                  </div>
                  <p className="tabular text-xs sm:text-sm">
                    {formatMoment(row.starts_at)}{" "}
                    <span className="text-muted-foreground">—</span>{" "}
                    {formatMoment(row.ends_at)}
                  </p>
                  {canManage && <DeleteTimeOffButton id={row.id} />}
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}
