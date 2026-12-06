import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Archive, History } from "lucide-react";
import { BackLink } from "@/components/back-link";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requireStaff } from "@/lib/auth/session";
import {
  getMedicalRecord,
  getVisitForMedicalRecord,
  listDiagnosesByRecord,
  listMedicalRecordsByVisit,
  listTreatmentsByRecord,
} from "@/lib/db/medical-records";
import { listAttachmentsByRecordIds } from "@/lib/db/medical-record-attachments";
import { listPrescriptionItems, listPrescriptionsByVisit } from "@/lib/db/prescriptions";
import { PET_SPECIES_LABEL, type PetSpecies } from "@/lib/domain/patient";
import type { StaffRole } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { archiveMedicalRecordAction, restoreMedicalRecordAction } from "../actions";
import { AttachmentPanel } from "../attachments";
import { AmendRecordForm } from "../forms";

export const instant = false;

const READ_ROLES: readonly StaffRole[] = ["admin", "vet", "paramedic"];

const DATE_TIME = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});
const DATE = new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "Asia/Jakarta" });

function Item({ label, value, wide }: { label: string; value: string | null; wide?: boolean }) {
  return (
    <div className={cn("space-y-1", wide && "sm:col-span-2")}>
      <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{label}</p>
      <p className="text-sm whitespace-pre-wrap">{value || "—"}</p>
    </div>
  );
}

export default async function MedicalRecordDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lampiran?: string }>;
}) {
  await connection();
  const staff = await requireStaff();
  if (!READ_ROLES.includes(staff.role)) notFound();

  const { id } = await params;
  const { lampiran } = await searchParams;
  const record = await getMedicalRecord(id).catch(() => null);
  if (!record) notFound();

  const [visit, versions, prescriptions] = await Promise.all([
    getVisitForMedicalRecord(record.visit_id),
    listMedicalRecordsByVisit(record.visit_id),
    listPrescriptionsByVisit(record.visit_id),
  ]);

  // Diagnosis & tindakan ditulis ke versi yang aktif saat itu → tampilkan dari seluruh rantai.
  const versionIds = versions.map((v) => v.id);
  const [diagnoses, treatments, rxItems, attachments] = await Promise.all([
    Promise.all(versionIds.map(listDiagnosesByRecord)).then((r) => r.flat()),
    Promise.all(versionIds.map(listTreatmentsByRecord)).then((r) => r.flat()),
    Promise.all(
      prescriptions.filter((p) => p.status !== "cancelled").map((p) => listPrescriptionItems(p.id)),
    ).then((r) => r.flat()),
    listAttachmentsByRecordIds(versionIds),
  ]);

  const versionNo = versions.findIndex((v) => v.id === record.id) + 1;
  const latest = versions.at(-1) ?? record;
  const isLatest = latest.id === record.id;
  const archived = latest.archived_at !== null;
  const pet = visit?.pet;
  const isAdmin = staff.role === "admin";
  // Admin ikut menulis (ADR 0009); ubah tetap = versi baru, bukan UPDATE isi klinis.
  const canAmend = ["vet", "admin"].includes(staff.role) && isLatest && !archived;

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <BackLink
        href="/admin/medis"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" />
        Rekam medis
      </BackLink>

      {lampiran === "gagal" && (
        <p
          role="alert"
          className="border-destructive/30 bg-destructive/5 text-destructive rounded-lg border px-4 py-3 text-sm"
        >
          Versi baru tersimpan, tetapi ada lampiran yang gagal diunggah. Tambahkan ulang lewat
          tombol Ubah.
        </p>
      )}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold">
            {DATE_TIME.format(new Date(visit?.checked_in_at ?? versions[0]?.created_at ?? record.created_at))}
          </h1>
          <p className="text-muted-foreground mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <span>
              {pet?.name ?? "—"}
              {pet ? ` (${PET_SPECIES_LABEL[pet.species as PetSpecies] ?? pet.species})` : ""}
            </span>
            <span>· {pet?.client?.full_name ?? "—"}</span>
            {visit?.doctor && <span>· {visit.doctor.full_name}</span>}
            <Badge variant={isLatest ? "secondary" : "outline"}>
              Versi {versionNo}
              {!isLatest && " · lama"}
            </Badge>
          </p>
        </div>
        {canAmend && <AmendRecordForm record={record} />}
      </div>

      {archived && (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div className="flex items-start gap-2 text-sm">
              <Archive className="text-destructive mt-0.5 size-4 shrink-0" />
              <div>
                <p className="font-medium">Diarsipkan</p>
                <p className="text-muted-foreground">Alasan: {latest.archive_reason ?? "—"}</p>
              </div>
            </div>
            {isAdmin && (
              <form action={restoreMedicalRecordAction.bind(null, latest.id)}>
                <Button type="submit" size="sm" variant="outline">
                  Pulihkan
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      )}

      {!isLatest && (
        <p className="bg-muted text-muted-foreground rounded-lg px-4 py-3 text-sm">
          Ini versi lama dan tidak bisa diubah.{" "}
          <Link href={`/admin/medis/${latest.id}`} className="text-foreground underline">
            Lihat versi terbaru
          </Link>
        </p>
      )}

      <Card>
        <CardContent className="grid gap-5 py-6 sm:grid-cols-2">
          <Item label="Subjektif (keluhan)" value={record.subjective} />
          <Item label="Objektif (pemeriksaan fisik)" value={record.objective} />
          <Item label="Asesmen (diagnosis)" value={record.assessment} />
          <Item label="Rencana (tindakan)" value={record.plan} />
          {record.follow_up_on && (
            <Item label="Follow-up" value={DATE.format(new Date(record.follow_up_on))} />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Diagnosis &amp; tindakan</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {diagnoses.length + treatments.length === 0 && (
            <p className="text-muted-foreground">Tidak ada diagnosis atau tindakan tercatat.</p>
          )}
          {diagnoses.map((d) => (
            <p key={d.id}>
              <span className="font-medium">{d.name}</span>
              {d.code && <span className="text-muted-foreground"> · {d.code}</span>}
              {d.is_primary && <Badge variant="outline" className="ml-2">Utama</Badge>}
            </p>
          ))}
          {treatments.map((t) => (
            <p key={t.id}>
              <span className="font-medium">{t.name}</span>
              {t.notes && <span className="text-muted-foreground"> · {t.notes}</span>}
            </p>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Obat yang diresepkan ({rxItems.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {rxItems.length === 0 ? (
            <p className="text-muted-foreground">Tidak ada obat diresepkan.</p>
          ) : (
            rxItems.map((item) => (
              <p key={item.id}>
                <span className="font-medium">{item.drug_name_snapshot}</span>
                <span className="text-muted-foreground">
                  {" "}
                  · {item.quantity} · {item.frequency} · {item.duration_days} hari
                </span>
              </p>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Lampiran</CardTitle>
        </CardHeader>
        <CardContent>
          <AttachmentPanel
            recordId={record.id}
            attachments={attachments}
            canUpload={false}
            canArchive={isAdmin}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="size-4" />
            Riwayat perubahan
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="space-y-3">
            {[...versions].reverse().map((v, i) => {
              const no = versions.length - i;
              return (
                <li key={v.id} className="flex gap-3 text-sm">
                  <span
                    className={cn(
                      "mt-1.5 size-2 shrink-0 rounded-full",
                      v.id === latest.id ? "bg-primary" : "bg-muted-foreground/40",
                    )}
                  />
                  <div>
                    <p>
                      <Link
                        href={`/admin/medis/${v.id}`}
                        className={cn("font-medium hover:underline", v.id === record.id && "underline")}
                      >
                        Versi {no}
                      </Link>
                      <span className="text-muted-foreground">
                        {" "}
                        · {v.author_name ?? "—"} · {DATE_TIME.format(new Date(v.created_at))}
                      </span>
                    </p>
                    <p className="text-muted-foreground">
                      {no === 1 ? "Versi awal, ditulis saat pemeriksaan." : v.change_note || "Revisi dari ruang periksa."}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </CardContent>
      </Card>

      {isAdmin && !archived && (
        <Card className="border-destructive/30">
          <CardHeader>
            <CardTitle className="text-base">Arsipkan rekam medis</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              action={archiveMedicalRecordAction.bind(null, latest.id)}
              className="flex flex-col gap-2 sm:flex-row"
            >
              <Input name="reason" required placeholder="Alasan, misal: salah input hewan" aria-label="Alasan arsip" />
              <ConfirmSubmit message="Arsipkan rekam medis ini? Data tidak dihapus dan bisa dipulihkan dari tab Diarsipkan.">
                <Archive className="size-4" />
                Arsipkan
              </ConfirmSubmit>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
