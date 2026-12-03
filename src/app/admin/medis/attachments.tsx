"use client";

import { useActionState } from "react";
import { Archive, Download, FileImage, FileText, Paperclip } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { FormState } from "@/lib/action";
import { cn } from "@/lib/utils";
import {
  archiveAttachmentAction,
  downloadAttachmentAction,
  uploadAttachmentAction,
} from "./actions";

const INITIAL: FormState = { ok: false };

export type AttachmentItem = {
  id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  created_at: string;
};

function Alert({ state }: { state: FormState }) {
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

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function DownloadForm({ attachment }: { attachment: AttachmentItem }) {
  const [state, action, pending] = useActionState(downloadAttachmentAction, INITIAL);
  return (
    <div className="space-y-1">
      <form action={action}>
        <input type="hidden" name="attachment_id" value={attachment.id} />
        <Button type="submit" size="sm" variant="outline" disabled={pending}>
          <Download className="size-3.5" aria-hidden="true" />
          {pending ? "Membuka…" : "Buka"}
        </Button>
      </form>
      {state.message && <p className="text-destructive text-xs">{state.message}</p>}
    </div>
  );
}

function ArchiveForm({ attachment }: { attachment: AttachmentItem }) {
  const [state, action, pending] = useActionState(archiveAttachmentAction, INITIAL);
  return (
    <details className="text-xs">
      <summary className="text-muted-foreground cursor-pointer select-none">Arsipkan</summary>
      <form action={action} className="mt-2 space-y-1.5">
        <input type="hidden" name="attachment_id" value={attachment.id} />
        <Input
          name="reason"
          required
          minLength={3}
          maxLength={300}
          placeholder={`Alasan arsip ${attachment.file_name}`}
          aria-label="Alasan arsip lampiran"
          className="h-8 text-xs"
        />
        <Button type="submit" size="sm" variant="destructive" disabled={pending}>
          <Archive className="size-3.5" aria-hidden="true" />
          {pending ? "Mengarsipkan…" : "Arsipkan"}
        </Button>
        {state.message && <Alert state={state} />}
      </form>
    </details>
  );
}

/**
 * Daftar + unggah lampiran untuk satu rekam medis.
 * File dibuka lewat Server Action (signed URL), bukan URL publik.
 */
export function AttachmentPanel({
  recordId,
  attachments,
  canUpload,
  canArchive,
}: {
  recordId: string;
  attachments: readonly AttachmentItem[];
  canUpload: boolean;
  canArchive: boolean;
}) {
  const [uploadState, uploadAction, uploadPending] = useActionState(uploadAttachmentAction, INITIAL);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-sm font-medium">
        <Paperclip className="text-muted-foreground size-4" aria-hidden="true" />
        Lampiran
        {attachments.length > 0 && <Badge variant="secondary">{attachments.length}</Badge>}
      </div>

      {attachments.length === 0 ? (
        <p className="text-muted-foreground text-sm">Belum ada lampiran.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {attachments.map((attachment) => {
            const isPdf = attachment.mime_type === "application/pdf";
            const Icon = isPdf ? FileText : FileImage;
            return (
              <li key={attachment.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                <Icon className="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{attachment.file_name}</p>
                  <p className="text-muted-foreground text-xs">
                    {formatBytes(attachment.size_bytes)} ·{" "}
                    {new Date(attachment.created_at).toLocaleString("id-ID", {
                      dateStyle: "short",
                      timeStyle: "short",
                      timeZone: "Asia/Jakarta",
                    })}
                  </p>
                </div>
                <DownloadForm attachment={attachment} />
                {canArchive && <ArchiveForm attachment={attachment} />}
              </li>
            );
          })}
        </ul>
      )}

      {canUpload && (
        <form action={uploadAction} className="space-y-2 rounded-lg border border-dashed p-3">
          <input type="hidden" name="medical_record_id" value={recordId} />
          <Input
            name="file"
            type="file"
            accept="image/png,image/jpeg,image/webp,application/pdf"
            required
            aria-label="Pilih lampiran"
            className="text-sm"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-muted-foreground text-xs">PNG, JPEG, WebP, atau PDF · maks 10 MB.</p>
            <Button type="submit" size="sm" disabled={uploadPending}>
              {uploadPending ? "Mengunggah…" : "Unggah"}
            </Button>
          </div>
          {uploadState.message && <Alert state={uploadState} />}
        </form>
      )}
    </div>
  );
}
