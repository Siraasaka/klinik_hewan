"use client";

import { useActionState, useState } from "react";
import { AlertTriangle, FileText, Stethoscope, Activity, RotateCcw, ChevronDown, Pill, CheckCircle, AlertCircle, PlusCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import type { FormState } from "@/lib/action";
import { cn } from "@/lib/utils";
import { findDrugAllergyConflicts } from "@/lib/domain/prescription";
import {
  ATTACHMENT_MAX_BATCH_BYTES,
  ATTACHMENT_MAX_BYTES,
} from "@/lib/domain/medical-record-attachment";
import { AttachmentPanel, type AttachmentItem } from "./attachments";
import {
  createDiagnosisAction,
  amendMedicalRecordAction,
  createMedicalRecordAction,
  createTreatmentAction,
  createPrescriptionAction,
  addPrescriptionItemAction,
  approvePrescriptionItemAction,
  dispensePrescriptionAction,
  finalizePrescriptionAction,
} from "./actions";

const INITIAL: FormState = { ok: false };

function FieldError({ error }: { error?: string[] }) {
  if (!error?.length) return null;
  return <p role="alert" className="text-destructive text-xs">{error[0]}</p>;
}

function Field({
  label,
  htmlFor,
  error,
  className,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string[];
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      <FieldError error={error} />
    </div>
  );
}

function FormAlert({ state }: { state: FormState }) {
  if (!state.message) return null;
  return (
    <p
      role="alert"
      className={cn(
        "rounded-lg border px-3 py-2 text-sm",
        state.ok
          ? "border-primary/30 bg-primary/5 text-primary"
          : "border-destructive/30 bg-destructive/10 text-destructive",
      )}
    >
      {state.message}
    </p>
  );
}

/** Banner peringatan alergi berat. */
export function SevereAllergyBanner({ allergens }: { allergens: string[] }) {
  if (allergens.length === 0) return null;
  return (
    <div className="relative rounded-lg border-2 border-danger/50 bg-danger/5 p-4" role="alert">
      <div className="flex items-start gap-3">
        <AlertTriangle className="text-danger size-5 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="flex-1">
          <p className="font-semibold text-danger">⚠ Alergi Berat</p>
          <p className="text-sm text-danger/90 mt-1">
            Hewan ini memiliki alergi berat terhadap: <strong>{allergens.join(", ")}</strong>.
          </p>
          <p className="text-xs text-danger/70 mt-2">
            Pastikan tidak meresepkan atau memberikan obat/tindakan yang mengandung alergen di atas.
            Konfirmasi dengan klien sebelum melanjutkan.
          </p>
        </div>
      </div>
    </div>
  );
}

/** Form SOAP untuk dokter. */
export function SoapForm({
  visitId,
  petName,
  currentRecordId,
  isRevision,
}: {
  visitId: string;
  petName: string;
  currentRecordId?: string;
  isRevision?: boolean;
}) {
  const [state, action, pending] = useActionState(createMedicalRecordAction, INITIAL);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <FileText className="size-4" />
          {isRevision ? "Revisi Rekam Medis" : "Catatan SOAP Baru"} · {petName}
        </CardTitle>
        <CardDescription>
          Isi subjektif, objektif, asesmen, dan rencana. Koreksi = revisi baru (append-only).
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={action} className="space-y-6">
          <input type="hidden" name="visit_id" value={visitId} />
          {currentRecordId && <input type="hidden" name="supersedes_id" value={currentRecordId} />}
          <FormAlert state={state} />

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Subjektif (Keluhan, riwayat)" htmlFor="subjective" error={state.errors?.subjective} className="sm:col-span-2">
              <Textarea
                id="subjective"
                name="subjective"
                placeholder="Keluhan utama, riwayat penyakit, gejala yang dirasakan hewan…"
                rows={4}
              />
            </Field>

            <Field label="Objektif (Temuan fisik, vital)" htmlFor="objective" error={state.errors?.objective} className="sm:col-span-2">
              <Textarea
                id="objective"
                name="objective"
                placeholder="Temuan pemeriksaan fisik, tanda vital, hasil lab awal…"
                rows={4}
              />
            </Field>

            <Field label="Asesmen (Diagnosis kerja)" htmlFor="assessment" error={state.errors?.assessment} className="sm:col-span-2">
              <Textarea
                id="assessment"
                name="assessment"
                placeholder="Diagnosis diferensial, diagnosis kerja, tingkat kepastian…"
                rows={3}
              />
            </Field>

            <Field label="Rencana (Terapi, tindakan, follow-up)" htmlFor="plan" error={state.errors?.plan} className="sm:col-span-2">
              <Textarea
                id="plan"
                name="plan"
                placeholder="Rencana pengobatan, tindakan yang akan dilakukan, edukasi klien…"
                rows={3}
              />
            </Field>

            <Field label="Follow-up pada (opsional)" htmlFor="follow_up_on" error={state.errors?.follow_up_on}>
              <Input
                id="follow_up_on"
                name="follow_up_on"
                type="date"
                inputMode="none"
              />
            </Field>
          </div>

          <div className="flex justify-end">
            <Button type="submit" disabled={pending} className="w-full sm:w-auto">
              {pending ? "Menyimpan…" : isRevision ? "Simpan Revisi" : "Simpan SOAP"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

/**
 * Ubah rekam medis dari menu Rekam medis. Disimpan sebagai versi baru;
 * catatan perubahan wajib supaya riwayat versi bisa dibaca.
 */
export function AmendRecordForm({
  record,
}: {
  record: {
    id: string;
    subjective: string | null;
    objective: string | null;
    assessment: string | null;
    plan: string | null;
    follow_up_on: string | null;
  };
}) {
  const [open, setOpen] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [state, action, pending] = useActionState(amendMedicalRecordAction, INITIAL);

  if (!open) {
    return (
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        Ubah
      </Button>
    );
  }

  const fields = [
    ["subjective", "Subjektif (keluhan, riwayat)", 4],
    ["objective", "Objektif (temuan fisik, vital)", 4],
    ["assessment", "Asesmen (diagnosis kerja)", 3],
    ["plan", "Rencana (terapi, tindakan)", 3],
  ] as const;

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="text-base">Ubah rekam medis</CardTitle>
        <CardDescription>Disimpan sebagai versi baru. Versi lama tetap tersimpan.</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={action} className="space-y-4">
          <input type="hidden" name="record_id" value={record.id} />
          <FormAlert state={state} />
          {fields.map(([name, label, rows]) => (
            <Field key={name} label={label} htmlFor={`amend-${name}`} error={state.errors?.[name]}>
              <Textarea id={`amend-${name}`} name={name} rows={rows} defaultValue={record[name] ?? ""} />
            </Field>
          ))}
          <Field label="Follow-up pada (opsional)" htmlFor="amend-follow_up_on" error={state.errors?.follow_up_on}>
            <Input
              id="amend-follow_up_on"
              name="follow_up_on"
              type="date"
              defaultValue={record.follow_up_on ?? ""}
              className="sm:max-w-56"
            />
          </Field>
          <Field label="Catatan perubahan" htmlFor="amend-change_note" error={state.errors?.change_note}>
            <Input
              id="amend-change_note"
              name="change_note"
              required
              placeholder="Misal: hasil lab keluar, dosis antibiotik dikurangi"
            />
          </Field>
          <Field label="Lampiran (opsional)" htmlFor="amend-files">
            <Input
              id="amend-files"
              name="files"
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp,application/pdf"
              className="text-sm"
              onChange={(event) => {
                const files = Array.from(event.currentTarget.files ?? []);
                if (files.some((file) => file.size > ATTACHMENT_MAX_BYTES)) {
                  setFileError("Satu file maksimal 10 MB.");
                } else if (
                  files.reduce((total, file) => total + file.size, 0) > ATTACHMENT_MAX_BATCH_BYTES
                ) {
                  setFileError("Total lampiran maksimal 10 MB per simpan.");
                } else {
                  setFileError(null);
                }
              }}
            />
            <p className="text-muted-foreground text-xs">
              PNG, JPEG, WebP, atau PDF · maks 10 MB per file, total 10 MB. Lampiran menempel ke
              versi baru.
            </p>
            {fileError && (
              <p role="alert" className="text-destructive text-xs">
                {fileError}
              </p>
            )}
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button type="submit" disabled={pending || !!fileError}>
              {pending ? "Menyimpan…" : "Simpan versi baru"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

/** Form diagnosis — hanya dokter. */
export function DiagnosisForm({
  medicalRecordId,
  recordIndex,
}: {
  medicalRecordId: string;
  recordIndex: number;
}) {
  const [state, action, pending] = useActionState(createDiagnosisAction, INITIAL);
  const [show, setShow] = useState(false);

  return (
    <details className="group rounded-lg border" open={show}>
      <summary
        className="flex items-center gap-2 cursor-pointer list-none px-4 py-3 text-sm font-medium"
        onClick={(e) => {
          e.preventDefault();
          setShow(!show);
        }}
      >
        <Stethoscope className="size-4 text-muted-foreground" />
        Diagnosis
        <ChevronDown className="size-4 ml-auto transition-transform group-open:rotate-180" />
        <Badge variant="outline" className="ml-2">
          Baru
        </Badge>
      </summary>
      <div className="border-t px-4 py-4">
        <form action={action} className="space-y-4">
          <input type="hidden" name="medical_record_id" value={medicalRecordId} />
          <FormAlert state={state} />

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Kode (ICD-10 / custom)" htmlFor={`diag-code-${recordIndex}`} error={state.errors?.code}>
              <Input id={`diag-code-${recordIndex}`} name="code" placeholder="Contoh: A09, J18.9" />
            </Field>
            <Field label="Nama diagnosis *" htmlFor={`diag-name-${recordIndex}`} error={state.errors?.name}>
              <Input id={`diag-name-${recordIndex}`} name="name" placeholder="Contoh: Gastroenteritis akut" required />
            </Field>
          </div>

          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="is_primary" value="true" className="size-4 accent-primary" />
              Diagnosis utama
            </label>
          </div>

          <Field label="Catatan" htmlFor={`diag-notes-${recordIndex}`} error={state.errors?.notes}>
            <Textarea id={`diag-notes-${recordIndex}`} name="notes" placeholder="Opsional" rows={2} />
          </Field>

          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? "Menyimpan…" : "Tambah Diagnosis"}
            </Button>
          </div>
        </form>
      </div>
    </details>
  );
}

/** Form tindakan — dokter & paramedis. */
export function TreatmentForm({
  medicalRecordId,
  recordIndex,
  allergens,
}: {
  medicalRecordId: string;
  recordIndex: number;
  allergens: readonly string[];
}) {
  const [state, action, pending] = useActionState(createTreatmentAction, INITIAL);
  const [show, setShow] = useState(false);

  return (
    <details className="group rounded-lg border" open={show}>
      <summary
        className="flex items-center gap-2 cursor-pointer list-none px-4 py-3 text-sm font-medium"
        onClick={(e) => {
          e.preventDefault();
          setShow(!show);
        }}
      >
        <Activity className="size-4 text-muted-foreground" />
        Tindakan
        <ChevronDown className="size-4 ml-auto transition-transform group-open:rotate-180" />
        <Badge variant="outline" className="ml-2">
          Baru
        </Badge>
      </summary>
      <div className="border-t px-4 py-4">
        <form action={action} className="space-y-4">
          <input type="hidden" name="medical_record_id" value={medicalRecordId} />
          <FormAlert state={state} />

          <Field label="Nama tindakan *" htmlFor={`tx-name-${recordIndex}`} error={state.errors?.name}>
            <Input id={`tx-name-${recordIndex}`} name="name" placeholder="Contoh: Infus Ringer Laktat 500ml, Injeksi Antibiotik" required />
          </Field>

          <Field label="Catatan" htmlFor={`tx-notes-${recordIndex}`} error={state.errors?.notes}>
            <Textarea id={`tx-notes-${recordIndex}`} name="notes" placeholder="Dosis, rute, frekuensi, respons…" rows={2} />
          </Field>

          {allergens.length > 0 && (
            <div className="rounded-lg border border-warning/40 bg-warning/5 px-3 py-2 text-sm">
              <p className="font-medium text-warning">Alergi aktif: {allergens.join(", ")}</p>
              <label className="mt-2 flex items-start gap-2 text-xs">
                <input type="checkbox" name="confirm_allergy" value="true" className="mt-0.5 size-4 accent-primary" />
                <span>
                  Saya sudah memeriksa alergi aktif di atas; tindakan ini tidak memakai alergen tersebut
                  atau sudah dikonfirmasi dokter.
                </span>
              </label>
            </div>
          )}

          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? "Menyimpan…" : "Tambah Tindakan"}
            </Button>
          </div>
        </form>
      </div>
    </details>
  );
}

/** Daftar diagnosis untuk satu rekam medis. */
export function DiagnosisList({
  diagnoses,
  medicalRecordId,
  recordIndex,
  canWrite,
}: {
  diagnoses: readonly { id: string; code: string | null; name: string; is_primary: boolean; notes: string | null }[];
  medicalRecordId: string;
  recordIndex: number;
  canWrite: boolean;
}) {
  if (diagnoses.length === 0 && !canWrite) {
    return <p className="text-muted-foreground text-sm py-4 text-center">Belum ada diagnosis.</p>;
  }

  return (
    <div className="space-y-3">
      {diagnoses.map((diag) => (
        <Card key={diag.id} className="bg-muted/30">
          <CardContent className="pt-3 pb-3">
            <div className="flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-medium">{diag.name}</span>
                  {diag.code && (
                    <Badge variant="secondary" className="text-xs">
                      {diag.code}
                    </Badge>
                  )}
                  {diag.is_primary && (
                    <Badge className="bg-primary/10 text-primary text-xs">Utama</Badge>
                  )}
                </div>
                {diag.notes && <p className="text-sm text-muted-foreground mt-1">{diag.notes}</p>}
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
      {canWrite && <DiagnosisForm medicalRecordId={medicalRecordId} recordIndex={recordIndex} />}
    </div>
  );
}

/** Daftar tindakan untuk satu rekam medis. */
export function TreatmentList({
  treatments,
  medicalRecordId,
  recordIndex,
  allergens,
  canWrite,
}: {
  treatments: readonly { id: string; name: string; notes: string | null; performed_by: string | null; performed_at: string }[];
  medicalRecordId: string;
  recordIndex: number;
  allergens: readonly string[];
  canWrite: boolean;
}) {
  if (treatments.length === 0 && !canWrite) {
    return <p className="text-muted-foreground text-sm py-4 text-center">Belum ada tindakan.</p>;
  }

  return (
    <div className="space-y-3">
      {treatments.map((tx) => (
        <Card key={tx.id} className="bg-muted/30">
          <CardContent className="pt-3 pb-3">
            <div className="flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <p className="font-medium">{tx.name}</p>
                {tx.notes && <p className="text-sm text-muted-foreground mt-1">{tx.notes}</p>}
                <p className="text-xs text-muted-foreground mt-1">
                  {new Date(tx.performed_at).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" })}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
      {canWrite && (
        <TreatmentForm
          medicalRecordId={medicalRecordId}
          recordIndex={recordIndex}
          allergens={allergens}
        />
      )}
    </div>
  );
}

/** Kartu satu rekam medis (termasuk revisi). */
export function MedicalRecordCard({
  record,
  recordIndex,
  diagnoses,
  treatments,
  allergens,
  canWrite,
  canWriteClinical,
  attachments,
  canUploadAttachments,
  canArchiveAttachments,
}: {
  record: {
    id: string;
    subjective: string | null;
    objective: string | null;
    assessment: string | null;
    plan: string | null;
    follow_up_on: string | null;
    supersedes_id: string | null;
    superseded_at: string | null;
    superseded_by: string | null;
    created_at: string;
  };
  recordIndex: number;
  diagnoses: readonly { id: string; code: string | null; name: string; is_primary: boolean; notes: string | null }[];
  treatments: readonly { id: string; name: string; notes: string | null; performed_by: string | null; performed_at: string }[];
  allergens: readonly string[];
  canWrite: boolean;
  canWriteClinical: boolean;
  attachments?: readonly AttachmentItem[];
  canUploadAttachments?: boolean;
  canArchiveAttachments?: boolean;
}) {
  const isSuperseded = record.superseded_at !== null;
  const isRevision = record.supersedes_id !== null;

  return (
    <Card className={cn(isSuperseded && "border-muted/50 bg-muted/30")}>
      <CardHeader className={cn(isSuperseded && "bg-muted/50")}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CardTitle className="text-base">
              {isRevision ? (
                <>
                  <RotateCcw className="size-4 text-primary inline" />
                  Revisi
                </>
              ) : (
                <>
                  <FileText className="size-4 inline" />
                  Rekam Medis
                </>
              )}
            </CardTitle>
            {isSuperseded && (
              <Badge variant="secondary" className="text-xs line-through">
                Digantikan
              </Badge>
            )}
            {record.supersedes_id && !isSuperseded && (
              <Badge variant="outline" className="text-xs">
                Dasar revisi
              </Badge>
            )}
          </div>
          <div className="text-xs text-muted-foreground">
            Dibuat: {new Date(record.created_at).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" })}
            {record.follow_up_on && (
              <> · Follow-up: {new Date(record.follow_up_on).toLocaleDateString("id-ID")}</>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <Separator />
        <div className="grid gap-3 sm:grid-cols-2">
          {record.subjective && (
            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Subjektif</p>
              <p className="text-sm whitespace-pre-wrap">{record.subjective}</p>
            </div>
          )}
          {record.objective && (
            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Objektif</p>
              <p className="text-sm whitespace-pre-wrap">{record.objective}</p>
            </div>
          )}
          {record.assessment && (
            <div className="space-y-1 sm:col-span-2">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Asesmen</p>
              <p className="text-sm whitespace-pre-wrap">{record.assessment}</p>
            </div>
          )}
          {record.plan && (
            <div className="space-y-1 sm:col-span-2">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Rencana</p>
              <p className="text-sm whitespace-pre-wrap">{record.plan}</p>
            </div>
          )}
        </div>

        <Separator />
        <DiagnosisList
          diagnoses={diagnoses}
          medicalRecordId={record.id}
          recordIndex={recordIndex}
          canWrite={canWrite}
        />

        <Separator />
        <TreatmentList
          treatments={treatments}
          medicalRecordId={record.id}
          recordIndex={recordIndex}
          allergens={allergens}
          canWrite={canWriteClinical}
        />

        <Separator />
        <AttachmentPanel
          recordId={record.id}
          attachments={attachments ?? []}
          canUpload={!!canUploadAttachments}
          canArchive={!!canArchiveAttachments}
        />
      </CardContent>
    </Card>
  );
}

/** Badge status resep. */
function PrescriptionStatusBadge({ status }: { status: string }) {
  const variants: Record<string, string> = {
    draft: "bg-muted text-muted-foreground",
    final: "bg-primary/10 text-primary",
    dispensed: "bg-success/10 text-success",
    cancelled: "bg-destructive/10 text-destructive",
  };
  const labels: Record<string, string> = {
    draft: "Draft",
    final: "Final",
    dispensed: "Diserahkan",
    cancelled: "Dibatalkan",
  };
  return (
    <Badge variant="secondary" className={variants[status] ?? "bg-muted"}>
      {labels[status] ?? status}
    </Badge>
  );
}

/** Form buat resep baru (hanya dokter). */
export function PrescriptionForm({
  visitId,
  petName,
}: {
  visitId: string;
  petName: string;
}) {
  const [state, action, pending] = useActionState(createPrescriptionAction, INITIAL);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Pill className="size-4" />
          Resep Baru · {petName}
        </CardTitle>
        <CardDescription>
          Buat resep draft terlebih dahulu, lalu tambah item dan setujui dosis.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={action} className="space-y-4">
          <input type="hidden" name="visit_id" value={visitId} />
          <FormAlert state={state} />

          <Field label="Catatan (opsional)" htmlFor="rx-notes" error={state.errors?.notes}>
            <Textarea id="rx-notes" name="notes" placeholder="Catatan untuk apotek/klien…" rows={2} />
          </Field>

          <div className="flex justify-end">
            <Button type="submit" disabled={pending} className="w-full sm:w-auto">
              {pending ? "Membuat…" : "Buat Resep Draft"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

/** Form tambah item resep (hanya dokter, resep draft). */
export function PrescriptionItemForm({
  prescriptionId,
  drugs,
  petWeightKg,
  allergens,
}: {
  prescriptionId: string;
  drugs: readonly { id: string; name: string; generic: string | null; form: string; strength: string | null; unit: string; concentration_mg_per_ml: number | null }[];
  petWeightKg: number | null;
  allergens: readonly string[];
}) {
  const [state, action, pending] = useActionState(addPrescriptionItemAction, INITIAL);
  const [drugId, setDrugId] = useState("");
  const selectedDrug = drugs.find((drug) => drug.id === drugId);
  const allergyConflicts = selectedDrug
    ? findDrugAllergyConflicts(
        allergens.map((allergen) => ({ allergen, active: true })),
        selectedDrug,
      )
    : [];

  return (
    <details className="group rounded-lg border" open>
      <summary className="flex items-center gap-2 cursor-pointer list-none px-4 py-3 text-sm font-medium">
        <PlusCircle className="size-4 text-primary" />
        Tambah Item Resep
        <Badge variant="outline" className="ml-2">Draft</Badge>
      </summary>
      <div className="border-t px-4 py-4">
        <form action={action} className="space-y-4">
          <input type="hidden" name="prescription_id" value={prescriptionId} />
          <FormAlert state={state} />

          <Field label="Obat *" htmlFor="rx-drug" error={state.errors?.drug_id}>
            <Select name="drug_id" required value={drugId} onValueChange={setDrugId}>
              <SelectTrigger id="rx-drug">
                <SelectValue placeholder="Pilih obat" />
              </SelectTrigger>
              <SelectContent>
                {drugs.map((drug) => (
                  <SelectItem key={drug.id} value={drug.id}>
                    {drug.name} {drug.form} {drug.strength ?? ""} ({drug.unit})
                    {drug.concentration_mg_per_ml && ` · ${drug.concentration_mg_per_ml} mg/ml`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Frekuensi *" htmlFor="rx-frequency" error={state.errors?.frequency}>
              <Input
                id="rx-frequency"
                name="frequency"
                placeholder="Contoh: 2×1, 1×1, 3×1"
                required
                maxLength={50}
              />
            </Field>
            <Field label="Durasi (hari) *" htmlFor="rx-duration" error={state.errors?.duration_days}>
              <Input
                id="rx-duration"
                name="duration_days"
                type="number"
                min="1"
                max="365"
                step="1"
                required
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Jumlah (unit) *" htmlFor="rx-quantity" error={state.errors?.quantity}>
              <Input
                id="rx-quantity"
                name="quantity"
                type="number"
                min="1"
                step="1"
                required
              />
            </Field>
            <Field label="Petunjuk" htmlFor="rx-instructions" error={state.errors?.instructions}>
              <Input
                id="rx-instructions"
                name="instructions"
                placeholder="Contoh: Sesudah makan, Sebelum tidur"
                maxLength={500}
              />
            </Field>
          </div>

          {petWeightKg && (
            <div className="rounded-lg border border-info/40 bg-info/5 px-3 py-2 text-sm">
              <p className="font-medium text-info">Berat hewan: {petWeightKg} kg</p>
              <p className="text-xs text-info/80">
                Sistem tidak menghitung saran dosis. Dokter/admin WAJIB mengisi dosis yang disetujui
                (approved_dose_mg) sebelum resep difinalkan.
              </p>
            </div>
          )}

          {allergens.length > 0 && (
            <div className="rounded-lg border border-warning/40 bg-warning/5 px-3 py-2 text-sm">
              <p className="font-medium text-warning">Alergi aktif: {allergens.join(", ")}</p>
              <p className="text-xs text-warning/80 mt-1">
                Peringatan muncul otomatis bila nama/generic obat yang dipilih cocok dengan alergen.
              </p>
            </div>
          )}

          {allergyConflicts.length > 0 && (
            <div role="alert" className="rounded-lg border-2 border-danger/50 bg-danger/5 px-3 py-3 text-sm">
              <p className="font-semibold text-danger">
                ⚠ Obat ini cocok dengan alergi aktif: {allergyConflicts.join(", ")}
              </p>
              <label className="mt-2 flex items-start gap-2 text-xs text-danger/90">
                <input
                  type="checkbox"
                  name="confirm_allergy"
                  value="true"
                  required
                  className="mt-0.5 size-4 accent-primary"
                />
                <span>
                  Saya sudah memeriksa alergi ini bersama dokter/klien dan tetap akan meresepkan obat
                  tersebut.
                </span>
              </label>
            </div>
          )}

          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? "Menambahkan…" : "Tambah Item"}
            </Button>
          </div>
        </form>
      </div>
    </details>
  );
}

/** Form approve dosis untuk satu item — pakai useActionState biar Server Action compatible. */
function ApproveDoseForm({ itemId }: { itemId: string }) {
  const [state, action, pending] = useActionState(approvePrescriptionItemAction, INITIAL);

  return (
    <form action={action} className="mt-3 space-y-2">
      <input type="hidden" name="item_id" value={itemId} />
      <FormAlert state={state} />
      <div className="grid gap-2 sm:grid-cols-2">
        <Field label="Dosis disetujui (mg) *" htmlFor={`approve-mg-${itemId}`}>
          <Input
            id={`approve-mg-${itemId}`}
            name="approved_dose_mg"
            type="number"
            step="0.1"
            min="0.1"
            required
          />
        </Field>
        <Field label="Volume (ml, opsional)" htmlFor={`approve-ml-${itemId}`}>
          <Input
            id={`approve-ml-${itemId}`}
            name="approved_dose_ml"
            type="number"
            step="0.01"
            min="0.01"
          />
        </Field>
      </div>
      <div className="flex justify-end">
        <Button type="submit" size="sm" variant="default" disabled={pending}>
          <CheckCircle className="size-3.5 mr-1.5" />
          {pending ? "Menyetujui…" : "Setujui Dosis"}
        </Button>
      </div>
    </form>
  );
}

/** Item resep yang sudah ditambahkan — dengan tombol approve dosis. */
export function PrescriptionItemCard({
  item,
  canApprove,
}: {
  item: {
    id: string;
    drug_name_snapshot: string;
    calculated_dose_mg: number | null;
    approved_dose_mg: number | null;
    approved_dose_ml: number | null;
    frequency: string;
    duration_days: number;
    quantity: number;
    instructions: string | null;
  };
  canApprove: boolean;
}) {

  if (!canApprove && item.approved_dose_mg !== null) {
    // Sudah diapprove, tampilkan read-only
    return (
      <Card className="bg-success/5 border-success/20">
        <CardContent className="pt-3 pb-3">
          <div className="flex items-start gap-3">
            <CheckCircle className="text-success size-5 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="font-medium">{item.drug_name_snapshot}</p>
              <div className="flex flex-wrap gap-4 text-sm text-muted-foreground mt-1">
                <span>
                  Dosis: <strong>{item.approved_dose_mg} mg</strong>
                  {item.approved_dose_ml && <span> ({item.approved_dose_ml} ml)</span>}
                </span>
                <span>Frekuensi: {item.frequency}</span>
                <span>Durasi: {item.duration_days} hari</span>
                <span>Jumlah: {item.quantity}</span>
              </div>
              {item.instructions && <p className="text-xs text-muted-foreground mt-1">{item.instructions}</p>}
              {item.calculated_dose_mg !== null && item.calculated_dose_mg !== item.approved_dose_mg && (
                <p className="text-xs text-info mt-1">
                  Saran sistem: {item.calculated_dose_mg} mg (diganti oleh dokter)
                </p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className={item.approved_dose_mg === null ? "bg-warning/5 border-warning/20" : "bg-muted/30"}>
      <CardContent className="pt-3 pb-3">
        <div className="flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <p className="font-medium">{item.drug_name_snapshot}</p>
            <div className="flex flex-wrap gap-4 text-sm text-muted-foreground mt-1">
              <span>
                {item.calculated_dose_mg !== null && (
                  <>
                    Saran: <strong>{item.calculated_dose_mg} mg</strong>
                  </>
                )}
              </span>
              <span>Frekuensi: {item.frequency}</span>
              <span>Durasi: {item.duration_days} hari</span>
              <span>Jumlah: {item.quantity}</span>
            </div>
            {item.instructions && <p className="text-xs text-muted-foreground mt-1">{item.instructions}</p>}

            {canApprove && item.approved_dose_mg === null && (
              <ApproveDoseForm itemId={item.id} />
            )}
          </div>
          {item.approved_dose_mg === null && canApprove && (
            <div className="flex items-center" aria-label="Belum disetujui">
              <AlertCircle className="text-warning size-6 shrink-0 mt-1" aria-hidden="true" />
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/** Daftar item resep untuk satu resep. */
export function PrescriptionItemList({
  items,
  prescriptionStatus,
  canWrite,
}: {
  items: readonly {
    id: string;
    drug_name_snapshot: string;
    calculated_dose_mg: number | null;
    approved_dose_mg: number | null;
    approved_dose_ml: number | null;
    frequency: string;
    duration_days: number;
    quantity: number;
    instructions: string | null;
  }[];
  prescriptionStatus: string;
  canWrite: boolean;
}) {
  if (items.length === 0) {
    return (
      <p className="text-muted-foreground text-sm py-4 text-center">
        {prescriptionStatus === "draft" ? "Belum ada item. Tambah obat di bawah." : "Resep kosong."}
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {items.map((item) => (
        <PrescriptionItemCard
          key={item.id}
          item={item}
          canApprove={canWrite && prescriptionStatus === "draft" && item.approved_dose_mg === null}
        />
      ))}
    </div>
  );
}

/** Form dispense — dokter & paramedis, resep final. Stok dipotong FIFO di DB. */
function DispenseForm({ prescriptionId }: { prescriptionId: string }) {
  const [state, action, pending] = useActionState(dispensePrescriptionAction, INITIAL);

  return (
    <form action={action} className="space-y-3 rounded-lg border border-primary/30 bg-primary/5 px-3 py-3">
      <input type="hidden" name="prescription_id" value={prescriptionId} />
      <FormAlert state={state} />
      <p className="text-sm">
        Serahkan obat ke klien. Stok dipotong FIFO dari batch yang paling dekat kedaluwarsa dan
        tercatat di ledger stok.
      </p>
      <div className="flex justify-end">
        <Button type="submit" disabled={pending} className="w-full sm:w-auto">
          <CheckCircle className="size-3.5 mr-1.5" />
          {pending ? "Menyerahkan…" : "Serahkan Obat"}
        </Button>
      </div>
    </form>
  );
}

/** Kartu resep utuh (header + item + tombol finalkan/dispense). */
export function PrescriptionCard({
  prescription,
  items,
  drugs,
  petWeightKg,
  allergens,
  canWrite,
  canDispense,
}: {
  prescription: {
    id: string;
    status: string;
    notes: string | null;
    created_at: string;
    dispensed_at?: string | null;
  };
  items: readonly {
    id: string;
    drug_name_snapshot: string;
    calculated_dose_mg: number | null;
    approved_dose_mg: number | null;
    approved_dose_ml: number | null;
    frequency: string;
    duration_days: number;
    quantity: number;
    instructions: string | null;
  }[];
  drugs: readonly { id: string; name: string; generic: string | null; form: string; strength: string | null; unit: string; concentration_mg_per_ml: number | null }[];
  petWeightKg: number | null;
  allergens: readonly string[];
  canWrite: boolean;
  canDispense: boolean;
}) {
  const [finalizeState, finalizeAction, finalizePending] = useActionState(finalizePrescriptionAction, INITIAL);

  return (
    <Card className="border-primary/20">
      <CardHeader>
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <CardTitle className="text-base">
              <Pill className="size-4 inline" />
              Resep
            </CardTitle>
            <PrescriptionStatusBadge status={prescription.status} />
          </div>
          <div className="text-xs text-muted-foreground">
            Dibuat: {new Date(prescription.created_at).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" })}
            {prescription.dispensed_at && (
              <> · Diserahkan: {new Date(prescription.dispensed_at).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" })}</>
            )}
          </div>
        </div>
        {prescription.notes && (
          <CardDescription className="mt-2">{prescription.notes}</CardDescription>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {canWrite && prescription.status === "draft" && (
          <PrescriptionItemForm
            prescriptionId={prescription.id}
            drugs={drugs}
            petWeightKg={petWeightKg}
            allergens={allergens}
          />
        )}

        <Separator />

        <PrescriptionItemList
          items={items}
          prescriptionStatus={prescription.status}
          canWrite={canWrite}
        />

        {canWrite && prescription.status === "draft" && items.length > 0 && (
          <div className="flex justify-end pt-2">
            <form action={finalizeAction} className="w-full sm:w-auto">
              <input type="hidden" name="prescription_id" value={prescription.id} />
              <FormAlert state={finalizeState} />
              <Button type="submit" disabled={finalizePending} className="w-full sm:w-auto">
                {finalizePending ? "Mengfinalkan…" : (
                  <>
                    <CheckCircle className="size-3.5 mr-1.5" />
                    Finalkan Resep
                  </>
                )}
              </Button>
            </form>
          </div>
        )}

        {canDispense && prescription.status === "final" && (
          <DispenseForm prescriptionId={prescription.id} />
        )}

        {!canDispense && prescription.status === "final" && (
          <p className="text-muted-foreground text-sm">
            Menunggu dokter/paramedis menyerahkan obat.
          </p>
        )}
      </CardContent>
    </Card>
  );
}