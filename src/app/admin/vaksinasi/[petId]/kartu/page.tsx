import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PrintButton } from "@/components/print-button";
import { requireStaff } from "@/lib/auth/session";
import { getVaccinationCard } from "@/lib/db/vaccinations";
import { BackLink } from "@/components/back-link";

export const instant = false;

function formatDate(value: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" }).format(new Date(`${value}T00:00:00+07:00`));
}

export default async function VaccinationCardPage({ params }: { params: Promise<{ petId: string }> }) {
  await connection();
  await requireStaff();
  const { petId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(petId)) notFound();
  const card = await getVaccinationCard(petId);
  if (!card) notFound();

  return <div className="mx-auto w-full max-w-4xl space-y-4">
    <style>{`@page { size: A4 portrait; margin: 12mm; } @media print { html, body { background: #fff !important; } .vaccine-card { box-shadow: none !important; border: 1px solid #111 !important; } }`}</style>
    <div className="flex items-center justify-between gap-2 print:hidden">
      <Button variant="ghost" size="sm" asChild><BackLink href="/admin/vaksinasi"><ArrowLeft className="size-4" />Kembali</BackLink></Button>
      <PrintButton />
    </div>
    <article className="vaccine-card space-y-6 bg-white p-8 text-black shadow-sm ring-1 ring-black/10 print:p-8">
      <header className="border-b-2 border-black pb-5 text-center">
        <p className="text-sm uppercase tracking-[0.2em]">Klinik Hewan</p>
        <h1 className="mt-2 font-heading text-3xl font-bold">Kartu Vaksinasi</h1>
        <p className="mt-1 text-sm text-black/60">Dokumen riwayat vaksin hewan</p>
      </header>
      <section className="grid grid-cols-2 gap-4 rounded-lg border border-black/20 p-4 text-sm">
        <div><p className="text-black/60">Nama hewan</p><p className="font-semibold">{card.pet.name}</p></div>
        <div><p className="text-black/60">Jenis</p><p className="font-semibold capitalize">{card.pet.species}</p></div>
        <div className="col-span-2"><p className="text-black/60">Nama klien</p><p className="font-semibold">{card.pet.client_name}</p></div>
      </section>
      <table className="w-full border-collapse text-sm"><caption className="mb-3 text-left font-semibold">Riwayat vaksinasi</caption><thead><tr className="border-y border-black/30 text-left"><th className="p-2">Tanggal</th><th className="p-2">Program vaksin</th><th className="p-2">Booster berikutnya</th><th className="p-2">No. sertifikat</th></tr></thead><tbody>{card.vaccinations.length === 0 ? <tr><td colSpan={4} className="p-4 text-center text-black/60">Belum ada catatan vaksinasi.</td></tr> : card.vaccinations.map((item) => <tr key={item.id} className="border-b border-black/15"><td className="p-2">{formatDate(item.administered_on)}</td><td className="p-2">{item.program_name}</td><td className="p-2">{formatDate(item.next_due_on)}</td><td className="p-2">{item.certificate_number ?? "—"}</td></tr>)}</tbody></table>
      <footer className="border-t border-black/20 pt-4 text-xs text-black/60">Dicetak pada {new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "Asia/Jakarta" }).format(new Date())}. Simpan kartu ini untuk kunjungan berikutnya.</footer>
    </article>
  </div>;
}
