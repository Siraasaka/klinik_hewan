import { connection } from "next/server";
import {
  BedDouble,
  CircleCheck,
  Pencil,
  ShieldAlert,
  Wrench,
} from "lucide-react";
import { FormSheet } from "@/components/form-sheet";
import { MoreItems, PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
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
import { listBoardingLogs, listBoardingStays, listKennels } from "@/lib/db/boarding";
import { listOwnerPetOptions } from "@/lib/db/patients";
import { listQueueRows } from "@/lib/db/queue";
import { formatRupiah } from "@/lib/domain/money";
import { todayWib } from "@/lib/domain/scheduling";
import { CreateStayForm, KennelManager, StayActions } from "./forms";

export const instant = false;

const statusLabel: Record<string, string> = {
  active: "Dirawat",
  discharged: "Pulang",
  cancelled: "Batal",
};

const kennelKindLabel: Record<string, string> = {
  inap: "Rawat inap",
  penitipan: "Penitipan",
  isolasi: "Isolasi",
};

function formatDate(value: string | null) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeZone: "Asia/Jakarta",
  }).format(new Date(value));
}

export default async function BoardingPage({
  searchParams,
}: {
  searchParams: Promise<{ visit_id?: string; pet_id?: string; kind?: string }>;
}) {
  await connection();
  const staff = await requireStaff();
  const today = todayWib();
  const { visit_id: visitId = "", pet_id: petId = "", kind = "" } = await searchParams;
  const [pets, stays, kennels, visits] = await Promise.all([
    listOwnerPetOptions(),
    listBoardingStays(),
    listKennels(true),
    listQueueRows(today),
  ]);
  const logs = await listBoardingLogs(stays.map((stay) => stay.id));

  const activeStays = stays.filter((stay) => stay.status === "active");
  const pastStays = stays.filter((stay) => stay.status !== "active");
  const activeKennels = kennels.filter((kennel) => kennel.active);
  const occupiedIds = new Set(
    activeStays.map((stay) => stay.kennel_id).filter((id): id is string => Boolean(id)),
  );
  const availableKennels = activeKennels.filter((kennel) => !occupiedIds.has(kennel.id));
  const occupiedKennels = activeKennels.filter((kennel) => occupiedIds.has(kennel.id));
  const isolationKennels = activeKennels.filter((kennel) => kennel.kind === "isolasi");
  const brokenKennels = kennels.filter((kennel) => !kennel.active);
  const canManageKennels = staff.role === "admin";
  const canNote = ["admin", "vet", "paramedic"].includes(staff.role);

  const stats = [
    {
      label: "Kandang tersedia",
      value: availableKennels.length,
      hint: `dari ${activeKennels.length} kandang aktif`,
      icon: CircleCheck,
    },
    {
      label: "Kandang terpakai",
      value: occupiedKennels.length,
      hint: `${activeStays.length} hewan sedang dirawat`,
      icon: BedDouble,
    },
    {
      label: "Isolasi",
      value: isolationKennels.filter((kennel) => occupiedIds.has(kennel.id)).length,
      hint: `${isolationKennels.filter((kennel) => !occupiedIds.has(kennel.id)).length} tersedia`,
      icon: ShieldAlert,
    },
    {
      label: "Kandang rusak",
      value: brokenKennels.length,
      hint: "Nonaktif atau perlu perbaikan",
      icon: Wrench,
    },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <PageHeader
        title="Rawat inap & penitipan"
        description="Kandang, hewan yang sedang dirawat, dan catatan harian."
      >
        <FormSheet
          label="Rawat inap baru"
          title="Rawat inap baru"
          defaultOpen={Boolean(visitId)}
        >
          <CreateStayForm
            pets={pets}
            kennels={availableKennels}
            visits={visits}
            today={today}
            defaultPetId={petId}
            defaultVisitId={visitId}
            defaultKind={kind === "penitipan" ? "penitipan" : "inap"}
          />
        </FormSheet>
        {canManageKennels && (
          <FormSheet
            label="Kelola kandang"
            title="Kelola kandang"
            variant="outline"
            icon={<Pencil className="size-4" />}
          >
            <KennelManager kennels={kennels} />
          </FormSheet>
        )}
      </PageHeader>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.label}>
              <CardContent className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
                    {stat.label}
                  </p>
                  <p className="tabular font-heading mt-2 text-2xl font-semibold">
                    {stat.value}
                  </p>
                  <p className="text-muted-foreground mt-1 text-xs">{stat.hint}</p>
                </div>
                <span className="bg-accent text-accent-foreground grid size-9 place-items-center rounded-lg">
                  <Icon className="size-4" />
                </span>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Hewan dirawat</CardTitle>
            <CardDescription>
              {activeStays.length} hewan sedang dirawat atau dititipkan.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-0">
            {activeStays.length === 0 ? (
              <p className="text-muted-foreground px-6 py-10 text-center text-sm">
                Belum ada hewan yang dirawat.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-6">Nama hewan</TableHead>
                    <TableHead>Jenis</TableHead>
                    <TableHead>Kandang</TableHead>
                    <TableHead className="hidden sm:table-cell">Mulai</TableHead>
                    <TableHead className="pr-6 text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activeStays.map((stay) => (
                    <TableRow
                      key={stay.id}
                      data-stay-id={stay.id}
                      data-active-kennel={stay.kennel_code ?? ""}
                    >
                      <TableCell className="pl-6">
                        <p className="font-medium">{stay.pet_name}</p>
                        <p className="text-muted-foreground text-xs">
                          {stay.kind === "inap" ? "Rawat inap" : "Penitipan"} ·{" "}
                          {formatRupiah(stay.daily_rate)}/hari
                        </p>
                      </TableCell>
                      <TableCell className="capitalize">{stay.pet_species}</TableCell>
                      <TableCell>
                        {stay.kennel_code ? (
                          <Badge variant="outline">{stay.kennel_code}</Badge>
                        ) : (
                          "-"
                        )}
                      </TableCell>
                      <TableCell className="tabular hidden sm:table-cell">
                        {formatDate(stay.admitted_at)}
                      </TableCell>
                      <TableCell className="pr-6">
                        <StayActions
                          stay={stay}
                          logs={logs.filter((log) => log.stay_id === stay.id)}
                          today={today}
                          canNote={canNote}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Kandang tersedia</CardTitle>
            <CardDescription>
              {availableKennels.length} kandang siap dipakai.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {availableKennels.length === 0 ? (
              <p className="text-muted-foreground py-8 text-center text-sm">
                Semua kandang sedang terisi atau rusak.
              </p>
            ) : (
              <ul className="divide-y">
                {availableKennels.map((kennel) => (
                  <li
                    key={kennel.id}
                    className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div>
                      <p className="flex items-center gap-2 font-medium">
                        {kennel.code}
                        <Badge variant="outline">
                          {kennelKindLabel[kennel.kind] ?? kennel.kind}
                        </Badge>
                      </p>
                      <p className="text-muted-foreground mt-1 text-xs">
                        {kennel.size_label ?? "Ukuran belum diisi"} · kapasitas{" "}
                        {kennel.capacity}
                      </p>
                    </div>
                    <p className="tabular text-sm font-medium">
                      {formatRupiah(kennel.daily_rate)}
                      <span className="text-muted-foreground text-xs font-normal">
                        /hari
                      </span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Riwayat rawat inap</CardTitle>
          <CardDescription>
            Hunian yang sudah pulang atau dibatalkan.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {pastStays.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Belum ada riwayat rawat inap.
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
                    {formatDate(stay.admitted_at)} - {formatDate(stay.discharged_at)} ·{" "}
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
