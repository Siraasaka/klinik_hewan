import Link from "next/link";
import { cn } from "@/lib/utils";
import { connection } from "next/server";
import { CalendarClock, CalendarOff, ExternalLink, Inbox, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireStaff } from "@/lib/auth/session";
import { listBookingRequests, type BookingRequestRow } from "@/lib/db/bookings";
import { listDoctors } from "@/lib/db/public-booking";
import { listScheduleRules, listTimeOff } from "@/lib/db/scheduling";
import { PET_SPECIES_LABEL, type PetSpecies } from "@/lib/domain/patient";
import { WEEKDAY_LABEL } from "@/lib/domain/scheduling";
import {
  DecisionForm,
  DeleteTimeOffButton,
  ScheduleForm,
  TimeOffForm,
  ToggleScheduleButton,
} from "./forms";

export const instant = false;

const dateTimeFormat = new Intl.DateTimeFormat("id-ID", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

function formatMoment(value: string): string {
  return dateTimeFormat.format(new Date(value));
}

function speciesLabel(value: string): string {
  return PET_SPECIES_LABEL[value as PetSpecies] ?? value;
}

function doctorName(name: string | undefined): string {
  return name ?? "Dokter tidak dikenal";
}

function BookingRows({
  rows,
  canDecide,
}: {
  rows: BookingRequestRow[];
  canDecide: boolean;
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="pl-6">Waktu</TableHead>
          <TableHead>Hewan & pemilik</TableHead>
          <TableHead className="hidden md:table-cell">Keluhan</TableHead>
          <TableHead className="pr-6 text-right">Keputusan</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.id}>
            <TableCell className="pl-6 align-top">
              <p className="font-medium tabular-nums">{formatMoment(row.scheduled_at)}</p>
              <p className="text-muted-foreground text-xs">{row.reference}</p>
            </TableCell>
            <TableCell className="align-top">
              <p className="font-medium">
                {row.pet_name}{" "}
                <span className="text-muted-foreground text-xs">
                  · {speciesLabel(row.species)}
                </span>
              </p>
              <p className="text-muted-foreground text-xs">
                {row.owner_name} · <span className="tabular-nums">{row.phone}</span>
              </p>
            </TableCell>
            <TableCell className="text-muted-foreground hidden max-w-56 align-top text-xs md:table-cell">
              {row.complaint ?? "—"}
            </TableCell>
            <TableCell className="pr-6 align-top text-right">
              {canDecide ? (
                <DecisionForm id={row.id} />
              ) : (
                <Badge variant="outline">Menunggu</Badge>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export default async function JadwalPage() {
  await connection();
  const staff = await requireStaff();

  const [doctors, rules, timeOff, bookings] = await Promise.all([
    listDoctors(),
    listScheduleRules(),
    listTimeOff(),
    listBookingRequests(),
  ]);

  const canManage = staff.role === "owner" || staff.role === "admin";
  const canDecide = canManage || staff.role === "receptionist";

  const names = new Map(doctors.map((doctor) => [doctor.id, doctor.full_name]));
  const pending = bookings.filter((row) => row.status === "pending");
  const decided = bookings.filter((row) => row.status !== "pending").slice(0, 20);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold">Jadwal</h1>
          <p className="text-muted-foreground mt-1">
            Template mingguan dokter, jam libur, dan permintaan booking publik.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href="/booking" target="_blank" rel="noreferrer">
            <ExternalLink className="size-4" />
            Halaman booking publik
          </Link>
        </Button>
      </div>

      {canDecide && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Inbox className="size-4" />
              Permintaan booking
              {pending.length > 0 && <Badge>{pending.length}</Badge>}
            </CardTitle>
            <CardDescription>
              Hubungi pemilik lewat WhatsApp, lalu pilih Konfirmasi atau Tolak.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-0">
            {pending.length === 0 ? (
              <p className="text-muted-foreground px-6 py-8 text-center text-sm">
                Belum ada permintaan yang menunggu keputusan.
              </p>
            ) : (
              <BookingRows rows={pending} canDecide={canDecide} />
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarClock className="size-4" />
            Jadwal praktik mingguan
          </CardTitle>
          <CardDescription>
            Jam ini yang muncul di halaman booking.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {rules.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Belum ada jadwal. Tambahkan jam praktik dokter di bawah.
            </p>
          ) : (
            <div className="space-y-5">
              {[...new Set(rules.map((rule) => rule.staff_id))].map((staffId) => {
                const doctorRules = rules.filter((rule) => rule.staff_id === staffId);
                const active = doctorRules.filter((rule) => rule.active);
                return (
                  <div key={staffId} className="rounded-lg border">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b px-4 py-3">
                      <p className="font-medium">{doctorName(names.get(staffId))}</p>
                      <p className="text-muted-foreground text-sm">
                        Praktik {active.length} hari seminggu
                      </p>
                    </div>
                    <ul className="divide-y">
                      {doctorRules.map((rule) => (
                        <li
                          key={rule.id}
                          className={cn(
                            "flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-sm",
                            !rule.active && "text-muted-foreground",
                          )}
                        >
                          <span className="w-20 font-medium">{WEEKDAY_LABEL[rule.weekday] ?? "-"}</span>
                          <span className="tabular">
                            {rule.start_time} - {rule.end_time}
                          </span>
                          <span className="text-muted-foreground hidden sm:inline">
                            slot {rule.slot_minutes} menit
                          </span>
                          {!rule.active && <Badge variant="outline">Nonaktif</Badge>}
                          <span className="ml-auto">
                            {canManage && (
                              <ToggleScheduleButton
                                id={rule.id}
                                active={rule.active}
                                label={rule.active ? "Nonaktifkan" : "Aktifkan"}
                              />
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}

          {canManage && (
            <details className="rounded-lg border">
              <summary className="cursor-pointer list-none px-4 py-3 text-sm font-medium">
                <span className="inline-flex items-center gap-2">
                  <Plus className="size-4" />
                  Tambah jam praktik
                </span>
              </summary>
              <div className="border-t px-4 py-4">
                <ScheduleForm doctors={doctors} />
              </div>
            </details>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarOff className="size-4" />
            Jam libur & cuti
          </CardTitle>
          <CardDescription>
            Slot yang bertumpuk dengan jam libur diblokir otomatis di halaman booking.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {timeOff.length === 0 ? (
            <p className="text-muted-foreground text-sm">Tidak ada jam libur mendatang.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-6">Dokter</TableHead>
                  <TableHead>Mulai</TableHead>
                  <TableHead>Selesai</TableHead>
                  <TableHead className="hidden sm:table-cell">Alasan</TableHead>
                  <TableHead className="pr-6 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {timeOff.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="pl-6 font-medium">
                      {doctorName(names.get(row.staff_id))}
                    </TableCell>
                    <TableCell className="tabular-nums">{formatMoment(row.starts_at)}</TableCell>
                    <TableCell className="tabular-nums">{formatMoment(row.ends_at)}</TableCell>
                    <TableCell className="text-muted-foreground hidden text-xs sm:table-cell">
                      {row.reason ?? "-"}
                    </TableCell>
                    <TableCell className="pr-6 text-right">
                      {canManage && <DeleteTimeOffButton id={row.id} />}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          {canManage && (
            <details className="rounded-lg border">
              <summary className="cursor-pointer list-none px-4 py-3 text-sm font-medium">
                <span className="inline-flex items-center gap-2">
                  <Plus className="size-4" />
                  Blokir jam libur
                </span>
              </summary>
              <div className="border-t px-4 py-4">
                <TimeOffForm doctors={doctors} />
              </div>
            </details>
          )}
        </CardContent>
      </Card>

      {canDecide && decided.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Keputusan terakhir</CardTitle>
            <CardDescription>20 permintaan terbaru yang sudah diputuskan.</CardDescription>
          </CardHeader>
          <CardContent className="px-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-6">Waktu</TableHead>
                  <TableHead>Hewan & pemilik</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="pr-6 text-right">Catatan</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {decided.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="pl-6 tabular-nums">
                      {formatMoment(row.scheduled_at)}
                      <p className="text-muted-foreground text-xs">{row.reference}</p>
                    </TableCell>
                    <TableCell>
                      {row.pet_name}
                      <p className="text-muted-foreground text-xs">{row.owner_name}</p>
                    </TableCell>
                    <TableCell>
                      <Badge variant={row.status === "confirmed" ? "secondary" : "outline"}>
                        {row.status === "confirmed"
                          ? "Dikonfirmasi"
                          : row.status === "rejected"
                            ? "Ditolak"
                            : "Dibatalkan"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground pr-6 text-right text-xs">
                      {row.decision_note ?? "-"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
