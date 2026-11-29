"use client";

import { useState, useTransition } from "react";
import { Play, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requeueAction, runNowAction } from "./actions";

export function RequeueButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={pending}
      onClick={() => start(async () => setFailed(!(await requeueAction(id)).ok))}
    >
      <RotateCw className="size-3.5" />
      {failed ? "Gagal, coba lagi" : pending ? "…" : "Kirim ulang"}
    </Button>
  );
}

export function RunNowButton() {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  return (
    <div className="flex items-center gap-3">
      {message && (
        <span role="status" className="text-muted-foreground text-sm">
          {message}
        </span>
      )}
      <Button disabled={pending} onClick={() => start(async () => setMessage((await runNowAction()).message ?? null))}>
        <Play className="size-4" />
        {pending ? "Menjalankan…" : "Jalankan sekarang"}
      </Button>
    </div>
  );
}
