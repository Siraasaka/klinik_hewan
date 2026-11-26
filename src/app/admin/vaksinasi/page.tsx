import Link from "next/link";
import { connection } from "next/server";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireStaff } from "@/lib/auth/session";
import { listPetsForVaccination, listVaccinations, listVaccineDue, listVaccinePrograms } from "@/lib/db/vaccinations";
import { todayWib } from "@/lib/domain/scheduling";
import { VaccinationForm } from "./forms";

export const instant = false;

export default async function VaccinationPage() {
  await connection();
  const staff = await requireStaff();
  const allowed = ["owner", "admin", "vet", "paramedic", "receptionist"].includes(staff.role);
  if (!allowed) return <Card><CardContent className="py-10 text-center">Akses vaksinasi terbatas untuk staf klinik.</CardContent></Card>;
  const [programs, pets, due, history] = await Promise.all([listVaccinePrograms(), listPetsForVaccination(), listVaccineDue(), listVaccinations()]);
  return <div className="mx-auto w-full max-w-6xl space-y-6">
    <div><p className="text-sm text-muted-foreground">Operasional klinik</p><h1 className="font-heading text-2xl font-semibold">Vaksinasi</h1><p className="text-sm text-muted-foreground">Catat pemberian vaksin dan pantau jadwal booster hewan.</p></div>
    <VaccinationForm pets={pets} programs={programs} today={todayWib()} />
    <div className="grid gap-6 lg:grid-cols-2">
      <Card><CardHeader><CardTitle>Jatuh tempo</CardTitle><CardDescription>Program vaksin yang memiliki jadwal booster.</CardDescription></CardHeader><CardContent>{due.length === 0 ? <p className="text-sm text-muted-foreground">Belum ada vaksin jatuh tempo.</p> : <ul className="space-y-2 text-sm">{due.map((item) => <li key={`${item.pet_id}-${item.program_id}`} className="flex justify-between border-b pb-2"><span>{item.program_name}</span><span className="tabular-nums">{item.next_due_on}</span></li>)}</ul>}</CardContent></Card>
      <Card><CardHeader><CardTitle>Riwayat terbaru</CardTitle><CardDescription>{history.length} catatan terakhir.</CardDescription></CardHeader><CardContent>{history.length === 0 ? <p className="text-sm text-muted-foreground">Belum ada catatan vaksin.</p> : <ul className="space-y-2 text-sm">{history.slice(0, 12).map((item) => <li key={item.id} className="flex items-center justify-between gap-2 border-b pb-2"><span>{item.program_name} · {item.administered_on}</span><Link className="text-primary underline" href={`/admin/vaksinasi/${item.pet_id}/kartu`} target="_blank" rel="noreferrer">Kartu</Link></li>)}</ul>}</CardContent></Card>
    </div>
  </div>;
}
