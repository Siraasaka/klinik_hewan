import { VISIT_STATUS_LABEL, type VisitStatus } from "@/lib/domain/visit-status";
import { cn } from "@/lib/utils";

const STYLES: Record<VisitStatus, string> = {
  booked: "bg-muted text-muted-foreground",
  confirmed: "bg-info/10 text-info",
  checked_in: "bg-warning/10 text-warning",
  triaged: "bg-info/10 text-info",
  in_exam: "bg-primary/10 text-primary",
  treatment: "bg-accent text-accent-foreground",
  awaiting_payment: "bg-warning/10 text-warning",
  paid: "bg-success/10 text-success",
  completed: "bg-success/10 text-success",
  cancelled: "bg-muted text-muted-foreground line-through",
  no_show: "bg-danger/10 text-danger",
  rescheduled: "bg-muted text-muted-foreground",
};

export function VisitStatusBadge({
  status,
  className,
}: {
  status: VisitStatus;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        STYLES[status],
        className,
      )}
    >
      {VISIT_STATUS_LABEL[status]}
    </span>
  );
}
