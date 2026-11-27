import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getSession } from "@/lib/auth/session";
import { getVaccinationCard } from "@/lib/db/vaccinations";
import { redirect } from "next/navigation";

export const instant = false;

export default async function PortalVaccinePage({ params }: { params: Promise<{ petId: string }> }) {
  const session = await getSession();
  if (!session?.ownerId) redirect("/masuk");
  const { petId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(petId)) notFound();
  const card = await getVaccinationCard(petId);
  if (!card) notFound();
  const formatDate = (value: string | null) => value ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" }).format(new Date(`${value}T12:00:00+07:00`)) : "—";

  return <div className="mx-auto max-w-3xl space-y-5"><Button variant="ghost" size="sm" className="-ml-2" asChild><Link href="/portal/riwayat"><ArrowLeft className="size-4" />Riwayat</Link></Button><div><h1 className="font-heading text-2xl font-semibold">Kartu vaksin {card.pet.name}</h1><p className="text-muted-foreground text-sm">{card.pet.species} · {card.pet.owner_name}</p></div><Card><CardHeader><CardTitle className="text-base">Riwayat vaksinasi</CardTitle></CardHeader><CardContent className="space-y-2">{card.vaccinations.length === 0 ? <p className="text-muted-foreground text-sm">Belum ada catatan vaksinasi.</p> : card.vaccinations.map((item) => <article key={item.id} className="rounded-lg border p-3 text-sm"><div className="flex justify-between gap-3"><p className="font-medium">{item.program_name}</p><span>{formatDate(item.administered_on)}</span></div><p className="text-muted-foreground mt-1">Booster berikutnya: {formatDate(item.next_due_on)}</p>{item.certificate_number && <p className="text-muted-foreground">Sertifikat: {item.certificate_number}</p>}</article>)}</CardContent></Card></div>;
}
