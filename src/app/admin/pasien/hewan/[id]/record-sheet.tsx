"use client";

import { useState } from "react";
import { Archive, ExternalLink, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { AttachmentPanel, type AttachmentItem } from "@/app/admin/medis/attachments";
import { AmendRecordForm } from "@/app/admin/medis/forms";
import { archiveMedicalRecordAction } from "@/app/admin/medis/actions";
import type { DiagnosisRow, TreatmentRow } from "@/lib/db/medical-records";

type RecordDetail = {
  id: string;
  subjective: string | null;
  objective: string | null;
  assessment: string | null;
  plan: string | null;
  follow_up_on: string | null;
  supersedes_id: string | null;
  superseded_at: string | null;
  created_at: string;
  author_name?: string | null;
  change_note?: string | null;
  archived_at: string | null;
  archive_reason: string | null;
};

const dateTimeFmt = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});
const dateFmt = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeZone: "Asia/Jakarta",
});

function Field({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div className="space-y-1">
      <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">{label}</p>
      <p className="whitespace-pre-wrap text-sm">{value}</p>
    </div>
  );
}

export function RecordDetailSheet({
  record,
  diagnoses,
  treatments,
  attachments,
  canAmend,
  canArchive,
  canUpload,
  trigger,
}: {
  record: RecordDetail;
  diagnoses: readonly DiagnosisRow[];
  treatments: readonly TreatmentRow[];
  attachments: readonly AttachmentItem[];
  canAmend: boolean;
  canArchive: boolean;
  canUpload: boolean;
  trigger: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const archived = record.archived_at !== null;
  const soapEmpty =
    !record.subjective && !record.objective && !record.assessment && !record.plan;

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>{trigger}</SheetTrigger>
      <SheetContent className="data-[side=right]:w-full data-[side=right]:sm:max-w-xl">
        <SheetHeader className="border-b px-6 py-5">
          <div className="flex flex-wrap items-center gap-2 pr-8">
            <SheetTitle className="text-lg font-semibold">Detail rekam medis</SheetTitle>
            {record.supersedes_id && <Badge variant="outline">Revisi</Badge>}
            {record.superseded_at && <Badge variant="secondary">Digantikan</Badge>}
            {archived && <Badge variant="destructive">Diarsipkan</Badge>}
          </div>
          <SheetDescription>
            {dateTimeFmt.format(new Date(record.created_at))}
            {record.author_name ? ` · ${record.author_name}` : ""}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 pb-8">
          {archived && (
            <p className="border-destructive/30 bg-destructive/5 text-destructive rounded-lg border px-3 py-2 text-sm">
              Diarsipkan{record.archive_reason ? `: ${record.archive_reason}` : "."}
            </p>
          )}

          {soapEmpty ? (
            <p className="text-muted-foreground text-sm">Catatan SOAP kosong.</p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Subjektif" value={record.subjective} />
              <Field label="Objektif" value={record.objective} />
              <div className="sm:col-span-2">
                <Field label="Asesmen" value={record.assessment} />
              </div>
              <div className="sm:col-span-2">
                <Field label="Rencana" value={record.plan} />
              </div>
            </div>
          )}

          {record.follow_up_on && (
            <p className="text-muted-foreground text-sm">
              Kontrol ulang:{" "}
              <span className="text-foreground">
                {dateFmt.format(new Date(`${record.follow_up_on}T00:00:00+07:00`))}
              </span>
            </p>
          )}

          <Separator />

          <div className="space-y-2">
            <p className="text-sm font-medium">Diagnosis</p>
            {diagnoses.length === 0 ? (
              <p className="text-muted-foreground text-sm">Tidak ada diagnosis.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {diagnoses.map((d) => (
                  <Badge key={d.id} variant={d.is_primary ? "default" : "secondary"}>
                    {d.name}
                    {d.code ? ` (${d.code})` : ""}
                  </Badge>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium">Tindakan</p>
            {treatments.length === 0 ? (
              <p className="text-muted-foreground text-sm">Tidak ada tindakan.</p>
            ) : (
              <ul className="list-inside list-disc space-y-1 text-sm">
                {treatments.map((t) => (
                  <li key={t.id}>
                    {t.name}
                    {t.notes ? <span className="text-muted-foreground"> — {t.notes}</span> : null}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <Separator />

          <AttachmentPanel
            recordId={record.id}
            attachments={attachments}
            canUpload={canUpload}
            canArchive={canArchive}
          />

          {(canAmend || canArchive) && <Separator />}

          {canAmend && (
            <div className="space-y-2">
              <p className="flex items-center gap-2 text-sm font-medium">
                <History className="size-4" />
                Ubah (versi baru)
              </p>
              <AmendRecordForm record={record} />
            </div>
          )}

          {canArchive && !archived && (
            <div className="space-y-2">
              <p className="text-sm font-medium">Arsipkan rekam medis</p>
              <form
                action={archiveMedicalRecordAction.bind(null, record.id)}
                className="flex flex-col gap-2 sm:flex-row"
              >
                <Input
                  name="reason"
                  required
                  placeholder="Alasan arsip"
                  aria-label="Alasan arsip"
                />
                <ConfirmSubmit message="Arsipkan rekam medis ini? Data tidak dihapus dan bisa dipulihkan.">
                  <Archive className="size-4" />
                  Arsipkan
                </ConfirmSubmit>
              </form>
            </div>
          )}

          <div className="border-t pt-4">
            <Button variant="outline" size="sm" asChild>
              <a href={`/admin/medis/${record.id}`} target="_blank" rel="noreferrer">
                <ExternalLink className="size-4" />
                Halaman rekam medis
              </a>
            </Button>
            <p className="text-muted-foreground mt-2 text-xs">
              Untuk riwayat versi lengkap dan resep.
            </p>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
