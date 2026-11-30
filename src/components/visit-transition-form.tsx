"use client";

import { useActionState } from "react";
import { transitionVisitAction } from "@/app/admin/antrean/actions";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/action";
import { TRANSITION_LABEL } from "@/lib/domain/queue";
import type { VisitStatus } from "@/lib/domain/visit-status";
import { cn } from "@/lib/utils";

const INITIAL: FormState = { ok: false };

/** Tombol transisi status legal (satu form, banyak tombol). */
export function TransitionForm({
  visitId,
  transitions,
  priority,
  labels,
  size = "sm",
  className,
}: {
  visitId: string;
  transitions: VisitStatus[];
  priority: boolean;
  /** Label per status tujuan; menimpa `TRANSITION_LABEL` (mis. "Mulai periksa"). */
  labels?: Partial<Record<VisitStatus, string>>;
  size?: "sm" | "default";
  className?: string;
}) {
  const [state, action, pending] = useActionState(transitionVisitAction, INITIAL);

  if (transitions.length === 0) return null;

  return (
    <form
      action={action}
      className={cn("flex w-full flex-wrap items-center gap-2", className)}
    >
      <input type="hidden" name="visit_id" value={visitId} />
      {[...transitions]
        .sort((a, b) => Number(a === "cancelled") - Number(b === "cancelled"))
        .map((to, index) => (
        <Button
          key={to}
          type="submit"
          name="to"
          value={to}
          size={size}
          variant={to === "cancelled" ? "ghost" : index === 0 ? "default" : "outline"}
          className={
            to === "cancelled"
              ? "text-muted-foreground hover:text-destructive ml-auto"
              : undefined
          }
          disabled={pending}
        >
          {labels?.[to] ??
            (to === "triaged"
              ? "Panggil"
              : to === "in_exam" && priority
                ? "Periksa darurat"
                : TRANSITION_LABEL[to])}
        </Button>
      ))}
      {state.message && !state.ok && (
        <p role="alert" className="text-destructive w-full text-xs">
          {state.message}
        </p>
      )}
    </form>
  );
}
