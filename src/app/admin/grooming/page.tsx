import { FormSheet } from "@/components/form-sheet";
import { connection } from "next/server";
import { MoreItems, PageHeader } from "@/components/page-header";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireStaff } from "@/lib/auth/session";
import {
  listGroomerOptions,
  listGroomingBookings,
  listGroomingServices,
} from "@/lib/db/grooming";
import { listOwnerPetOptions } from "@/lib/db/patients";
import { GROOMING_STATUS_LABEL } from "@/lib/domain/grooming";
import { formatRupiah } from "@/lib/domain/money";
import { todayWib } from "@/lib/domain/scheduling";
import { GroomingForm, GroomingStatusForm } from "./forms";

export const instant = false;

const writeRoles = ["admin", "receptionist", "paramedic"];

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(value));
}

export default async function GroomingPage({
  searchParams,
}: {
  searchParams: Promise<{ visit_id?: string; pet_id?: string; service_id?: string }>;
}) {
  await connection();
  const staff = await requireStaff();
  const canWrite = (writeRoles as readonly string[]).includes(staff.role);
  const today = todayWib();
  const { visit_id: visitId = "", pet_id: petId = "", service_id: serviceId = "" } =
    await searchParams;

  const [pets, services, groomers, bookings] = await Promise.all([
    listOwnerPetOptions(),
    listGroomingServices(),
    listGroomerOptions(),
    listGroomingBookings(),
  ]);

  const active = bookings.filter(
    (booking) =>
      booking.status === "booked" || booking.status === "in_progress",
  );
  const history = bookings.filter(
    (booking) =>
      booking.status !== "booked" && booking.status !== "in_progress",
  );

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <PageHeader
        title="Grooming"
        description="Jadwal grooming, groomer, dan statusnya."
      >
        {canWrite && (
          <FormSheet label="Jadwalkan grooming" defaultOpen={Boolean(visitId)}>
            <GroomingForm
              pets={pets}
              services={services}
              groomers={groomers}
              defaultSchedule={`${today}T09:00`}
              defaultPetId={petId}
              defaultServiceId={serviceId}
              visitId={visitId}
            />
          </FormSheet>
        )}
      </PageHeader>

      <Card>
        <CardHeader>
          <CardTitle>Jadwal aktif</CardTitle>
          <CardDescription>
            {active.length} jadwal menunggu atau sedang dikerjakan.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {active.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Belum ada jadwal grooming aktif.
            </p>
          ) : (
            <ul className="space-y-4 text-sm">
              {active.map((booking) => (
                <li
                  key={booking.id}
                  data-booking-id={booking.id}
                  className="flex flex-wrap items-start justify-between gap-3 border-b pb-4 last:border-b-0 last:pb-0"
                >
                  <div>
                    <p className="font-medium">
                      {booking.pet_name}
                      {booking.service_name ? ` · ${booking.service_name}` : ""}
                    </p>
                    <p className="text-muted-foreground">
                      {formatDateTime(booking.scheduled_at)} ·{" "}
                      {GROOMING_STATUS_LABEL[booking.status]}
                      {booking.groomer_name ? ` · ${booking.groomer_name}` : ""}
                      {booking.price > 0
                        ? ` · ${formatRupiah(booking.price)}`
                        : ""}
                    </p>
                    {booking.notes && (
                      <p className="text-muted-foreground">{booking.notes}</p>
                    )}
                  </div>
                  {canWrite && (
                    <GroomingStatusForm
                      bookingId={booking.id}
                      status={booking.status}
                    />
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Riwayat</CardTitle>
          <CardDescription>
            Jadwal yang selesai, batal, atau tidak datang.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Belum ada riwayat grooming.
            </p>
          ) : (
            <MoreItems
              className="space-y-2 text-sm"
              items={history.map((booking) => (
                <li
                  key={booking.id}
                  data-booking-id={booking.id}
                  className="flex flex-wrap justify-between gap-2 border-b pb-2"
                >
                  <span>
                    {booking.pet_name}
                    {booking.service_name ? ` · ${booking.service_name}` : ""}
                  </span>
                  <span className="text-muted-foreground">
                    {formatDateTime(booking.scheduled_at)} ·{" "}
                    {GROOMING_STATUS_LABEL[booking.status]}
                    {booking.price > 0
                      ? ` · ${formatRupiah(booking.price)}`
                      : ""}
                  </span>
                </li>
              ))}
            />
          )}
        </CardContent>
      </Card>

    </div>
  );
}
