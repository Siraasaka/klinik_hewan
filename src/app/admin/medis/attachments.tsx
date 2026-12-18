"use client";

import { useActionState, useState } from "react";
import { Archive, Download, Eye, FileImage, FileText, Paperclip } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { FormState } from "@/lib/action";
import { cn } from "@/lib/utils";
import {
  archiveAttachmentAction,
  attachmentLinksAction,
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

function AttachmentPreview({ attachment }: { attachment: AttachmentItem }) {
  const [open, setOpen] = useState(false);
  const [links, setLinks] = useState<{ viewUrl: string; downloadUrl: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isPdf = attachment.mime_type === "application/pdf";

  async function openPreview() {
    setOpen(true);
    setLinks(null);
    setError(null);
    setLoading(true);
    try {
      const result = await attachmentLinksAction(attachment.id);
      if ("error" in result) setError(result.error);
      else setLinks(result);
    } catch {
      setError("Gagal membuka lampiran. Coba lagi.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <Button type="button" size="sm" variant="outline" onClick={openPreview} disabled={loading}>
        <Eye className="size-3.5" aria-hidden="true" />
        {loading ? "Memuat…" : "Lihat"}
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="data-[side=right]:w-full data-[side=right]:sm:max-w-3xl">
          <SheetHeader>
            <SheetTitle className="truncate pr-8">{attachment.file_name}</SheetTitle>
            <SheetDescription>
              {formatBytes(attachment.size_bytes)} ·{" "}
              {new Date(attachment.created_at).toLocaleString("id-ID", {
                dateStyle: "short",
                timeStyle: "short",
                timeZone: "Asia/Jakarta",
              })}
            </SheetDescription>
          </SheetHeader>

          <div className="min-h-0 flex-1 overflow-auto px-4">
            {error ? (
              <Alert state={{ ok: false, message: error }} />
            ) : !links ? (
              <p className="text-muted-foreground text-sm">Memuat pratinjau…</p>
            ) : isPdf ? (
              <iframe
                src={links.viewUrl}
                title={attachment.file_name}
                className="h-full min-h-[70vh] w-full rounded-lg border"
              />
            ) : (
              <img
                src={links.viewUrl}
                alt={attachment.file_name}
                className="mx-auto max-h-[75vh] rounded-lg border object-contain"
              />
            )}
          </div>

          <SheetFooter className="flex-row justify-end gap-2">
            {links && (
              <Button asChild size="sm">
                <a href={links.downloadUrl}>
                  <Download className="size-3.5" aria-hidden="true" />
                  Unduh
                </a>
              </Button>
            )}
            <SheetClose asChild>
              <Button type="button" size="sm" variant="outline">
                Tutup
              </Button>
            </SheetClose>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </>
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
                <AttachmentPreview attachment={attachment} />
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
