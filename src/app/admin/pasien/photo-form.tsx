"use client";

import { useActionState } from "react";
import { ImageUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { FormState } from "@/lib/action";
import { uploadProfilePhotoAction } from "./actions";

const INITIAL: FormState = { ok: false };

/** Form unggah/ganti foto profil klien atau hewan (maks 5 MB, JPEG/PNG/WebP). */
export function ProfilePhotoForm({
  kind,
  entityId,
  hasPhoto,
}: {
  kind: "client" | "pet";
  entityId: string;
  hasPhoto: boolean;
}) {
  const [state, action, pending] = useActionState(uploadProfilePhotoAction, INITIAL);

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="entity_id" value={entityId} />
      <Input
        name="file"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        required
        aria-label={`Pilih foto ${kind === "client" ? "klien" : "hewan"}`}
        className="text-sm"
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground text-xs">JPEG, PNG, atau WebP · maks 5 MB.</p>
        <Button type="submit" size="sm" disabled={pending}>
          <ImageUp className="size-3.5" aria-hidden="true" />
          {pending ? "Mengunggah…" : hasPhoto ? "Ganti foto" : "Unggah foto"}
        </Button>
      </div>
      {state.message && (
        <p
          role="alert"
          className={state.ok ? "text-success text-sm" : "text-destructive text-sm"}
        >
          {state.message}
        </p>
      )}
    </form>
  );
}
