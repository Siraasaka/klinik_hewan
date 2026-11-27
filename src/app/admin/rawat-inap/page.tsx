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
  listBoardingLogs,
  listBoardingStays,
  listKennels,
} from "@/lib/db/boarding";
import { listOwnerPetOptions } from "@/lib/db/patients";
import { listQueueRows } from "@/lib/db/queue";
import { formatRupiah } from "@/lib/domain/money";
import { todayWib } from "@/lib/domain/scheduling";
import { BoardingForms, DischargeButton } from "./forms";

export const instant = false;

const statusLabel: Record<string, string> = {
  active: "Dirawat",
  discharged: "Pulang",
  cancelled: "Batal",
};

const logKindLabel: Record<string, string> = {
  note: "Catatan",
  feeding: "Makan",
  medication: "Obat",
  vitals: "Tanda vital",
  photo: "Foto",
};

function formatDate(value: string | null) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeZone: "Asia/Jakarta",
  }).format(new Date(value));
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(value));
}

export default async function BoardingPage() {
  await connection();
  await requireStaff();
  const today = todayWib();
  const [pets, stays, kennels, visits] = await Promise.all([
    listOwnerPetOptions(),
    listBoardingStays(),
    listKennels(),
    listQueueRows(today),
  ]);
  const logs = await listBoardingLogs(stays.map((stay) => stay.id));
  const activeStays = stays.filter((stay) => stay.status === "active");
  const pastStays = stays.filter((stay) => stay.status !== "active");

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <PageHeader
        title="Rawat inap & penitipan"
        description="Hewan yang sedang dirawat atau dititipkan."
      >
        <FormSheet label="Tambah hunian" title="Hunian dan catatan harian">      
        <BoardingForms
          pets={pets}
          stays={stays}
          kennels={kennels}
          visits={visits}
          today={today}
        />
      </FormSheet>
      </PageHeader>

      <Card>
        <CardHeader>
          <CardTitle>Hunian aktif</CardTitle>
          <CardDescription>
            {activeStays.length} hewan sedang dirawat atau dititipkan.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {activeStays.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Belum ada hunian aktif.
            </p>
          ) : (
            <ul className="space-y-4 text-sm">
              {activeStays.map((stay) => {
                const stayLogs = logs
                  .filter((log) => log.stay_id === stay.id)
                  .slice(0, 3);
                return (
                  <li
                    key={stay.id}
                    data-stay-id={stay.id}
                    data-active-kennel={stay.kennel_code ?? ""}
                    className="space-y-3 border-b pb-4 last:border-b-0 last:pb-0"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-medium">
                          {stay.pet_name} · kandang {stay.kennel_code ?? "-"}
                        </p>
                        <p className="text-muted-foreground">
                          {stay.kind === "inap" ? "Rawat inap" : "Penitipan"}{" "}
                          sejak {formatDate(stay.admitted_at)}
                          {stay.daily_rate > 0 &&
                            ` · ${formatRupiah(stay.daily_rate)}/hari`}
                        </p>
                        {stay.notes && (
                          <p className="text-muted-foreground">{stay.notes}</p>
                        )}
                      </div>
                      <DischargeButton stayId={stay.id} today={today} />
                    </div>
                    {stayLogs.length > 0 && (
                      <ul className="space-y-1 border-l-2 pl-3 text-muted-foreground">
                        {stayLogs.map((log) => (
                          <li key={log.id}>
                            <span className="font-medium text-foreground">
                              {logKindLabel[log.kind] ?? log.kind}
                            </span>{" "}
                            · {log.body} · {formatDateTime(log.recorded_at)}
                            {log.recorded_by_name
                              ? ` · ${log.recorded_by_name}`
                              : ""}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>


      <Card>
        <CardHeader>
          <CardTitle>Riwayat hunian</CardTitle>
          <CardDescription>
            Hunian yang sudah pulang atau dibatalkan.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {pastStays.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Belum ada riwayat hunian.
            </p>
          ) : (
            <MoreItems
              className="space-y-2 text-sm"
              items={pastStays.map((stay) => (
                <li
                  key={stay.id}
                  className="flex flex-wrap justify-between gap-2 border-b pb-2"
                >
                  <span>
                    {stay.pet_name} · kandang {stay.kennel_code ?? "-"}
                  </span>
                  <span className="text-muted-foreground">
                    {formatDate(stay.admitted_at)} -{" "}
                    {formatDate(stay.discharged_at)} ·{" "}
                    {statusLabel[stay.status] ?? stay.status}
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
