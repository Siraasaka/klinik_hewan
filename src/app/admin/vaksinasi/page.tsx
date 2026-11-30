import { FormSheet } from "@/components/form-sheet";
import Link from "next/link";
import { connection } from "next/server";
import { ChevronRight, Syringe } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireStaff } from "@/lib/auth/session";
import { getServiceWithPrices } from "@/lib/db/services";
import { listPetsForVaccination, listVaccinations, listVaccineDue, listVaccinePrograms } from "@/lib/db/vaccinations";
import { todayWib } from "@/lib/domain/scheduling";
import { matchVaccineProgram } from "@/lib/domain/visit-transfer";
import { cn } from "@/lib/utils";
import { VaccinationForm } from "./forms";

export const instant = false;

const dateFormat = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });

function formatDate(value: string) {
  return dateFormat.format(new Date(`${value}T12:00:00+07:00`));
}

function dueLabel(days: number) {
  if (days < 0) return { text: `Terlambat ${Math.abs(days)} hari`, tone: "bg-destructive/10 text-destructive" };
  if (days === 0) return { text: "Hari ini", tone: "bg-warning/10 text-warning" };
  if (days <= 7) return { text: `${days} hari lagi`, tone: "bg-warning/10 text-warning" };
  return { text: `${days} hari lagi`, tone: "bg-muted text-muted-foreground" };
}

export default async function VaccinationPage({
  searchParams,
}: {
  searchParams: Promise<{ visit_id?: string; pet_id?: string; service_id?: string }>;
}) {
  await connection();
  const staff = await requireStaff();
  const allowed = ["admin", "vet", "paramedic", "receptionist"].includes(staff.role);
  if (!allowed) return <Card><CardContent className="py-10 text-center">Akses vaksinasi terbatas untuk staf klinik.</CardContent></Card>;
  const { visit_id: visitId = "", pet_id: petId = "", service_id: serviceId = "" } = await searchParams;
  const [programs, pets, due, history] = await Promise.all([listVaccinePrograms(), listPetsForVaccination(), listVaccineDue(), listVaccinations()]);
  const service = serviceId ? await getServiceWithPrices(serviceId) : null;
  const defaultProgramId = matchVaccineProgram(service?.name, programs)?.id ?? "";
  const petName = (id: string) => pets.find((pet) => pet.id === id)?.name ?? "Hewan";

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <PageHeader
        title="Vaksinasi"
        description="Jadwal booster dan catatan vaksin."
      >
        <FormSheet label="Catat vaksin" defaultOpen={Boolean(visitId)}>
          <VaccinationForm
            pets={pets}
            programs={programs}
            today={todayWib()}
            defaultPetId={petId}
            defaultProgramId={defaultProgramId}
            visitId={visitId}
          />
        </FormSheet>
      </PageHeader>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Jatuh tempo</CardTitle>
            <CardDescription>Hewan yang perlu booster, paling dekat di atas.</CardDescription>
          </CardHeader>
          <CardContent className="px-0">
            {due.length === 0 ? (
              <p className="text-muted-foreground px-4 text-sm">Belum ada vaksin jatuh tempo.</p>
            ) : (
              <ul className="divide-y">
                {[...due]
                  .sort((a, b) => a.days_until_due - b.days_until_due)
                  .map((item) => {
                    const label = dueLabel(item.days_until_due);
                    return (
                      <li key={`${item.pet_id}-${item.program_id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                        <div className="min-w-0">
                          <p className="font-medium">{petName(item.pet_id)}</p>
                          <p className="text-muted-foreground">
                            {item.program_name} · <span className="tabular">{formatDate(item.next_due_on)}</span>
                          </p>
                        </div>
                        <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-medium", label.tone)}>{label.text}</span>
                      </li>
                    );
                  })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Riwayat terbaru</CardTitle>
            <CardDescription>Klik untuk membuka kartu vaksin hewan.</CardDescription>
          </CardHeader>
          <CardContent className="px-0">
            {history.length === 0 ? (
              <p className="text-muted-foreground px-4 text-sm">Belum ada catatan vaksin.</p>
            ) : (
              <ul className="divide-y">
                {history.slice(0, 12).map((item) => (
                  <li key={item.id}>
                    <Link
                      href={`/admin/vaksinasi/${item.pet_id}/kartu`}
                      target="_blank"
                      rel="noreferrer"
                      className="hover:bg-muted/50 flex items-center gap-3 px-4 py-3 text-sm"
                    >
                      <Syringe className="text-primary size-4 shrink-0" />
                      <span className="min-w-0 flex-1">
                        <span className="font-medium">{petName(item.pet_id)}</span>
                        <span className="text-muted-foreground"> · {item.program_name}</span>
                      </span>
                      <span className="text-muted-foreground tabular">{formatDate(item.administered_on)}</span>
                      <ChevronRight className="text-muted-foreground size-4" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

    </div>
  );
}
