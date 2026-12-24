import { Flag, Lock } from "lucide-react";
import type { ReactNode } from "react";

import { formatDeadline } from "@/lib/format";
import type { Priority, Status, TaskRow } from "@/lib/tasks";
import { cn } from "@/lib/utils";

const STATUS: Record<Status, { label: string; className: string }> = {
  locked: { label: "Locked", className: "bg-status-locked/15 text-status-locked" },
  open: { label: "Open", className: "bg-status-open/15 text-status-open" },
  in_progress: { label: "In progress", className: "bg-status-open/15 text-status-open" },
  submitted: { label: "In review", className: "bg-status-review/15 text-status-review" },
  supervisor_approved: { label: "Awaiting final", className: "bg-status-review/15 text-status-review" },
  approved: { label: "Approved", className: "bg-status-approved/15 text-status-approved" },
  rejected: { label: "Rejected", className: "bg-status-rejected/15 text-status-rejected" },
  escalated: { label: "Escalated", className: "bg-status-escalated/15 text-status-escalated" },
};

export function StatusBadge({ status }: { status: Status }) {
  const { label, className } = STATUS[status];
  return (
    <span
      className={cn(
        "inline-flex h-6 w-fit shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap",
        className,
      )}
    >
      {status === "locked" ? <Lock className="size-3" /> : <span className="size-1.5 rounded-full bg-current" />}
      {label}
    </span>
  );
}

const PRIORITY: Record<Priority, { label: string; className: string }> = {
  low: { label: "Low", className: "text-muted-foreground" },
  medium: { label: "Medium", className: "text-status-review" },
  high: { label: "High", className: "text-status-rejected" },
  urgent: { label: "Urgent", className: "font-semibold text-status-rejected" },
};

export function PriorityTag({ priority }: { priority: Priority }) {
  const { label, className } = PRIORITY[priority];
  return (
    <span className={cn("flex w-fit items-center gap-1 text-xs font-medium whitespace-nowrap", className)}>
      <Flag className={cn("size-3.5", priority === "urgent" && "fill-current")} />
      {label}
    </span>
  );
}

export function Deadline({ task }: { task: Pick<TaskRow, "deadline" | "is_overdue"> }) {
  return (
    <span className={cn("whitespace-nowrap", task.is_overdue ? "text-status-rejected" : "text-muted-foreground")}>
      {task.is_overdue && "Overdue: "}
      {formatDeadline(task.deadline)}
    </span>
  );
}

export function Card({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** Loading, error and empty messages all look the same. */
export function Notice({ children, onRetry }: { children: ReactNode; onRetry?: () => void }) {
  return (
    <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground" role="status">
      {children}
      {onRetry && (
        <button type="button" onClick={onRetry} className="ml-2 text-link underline underline-offset-4">
          Try again
        </button>
      )}
    </div>
  );
}

export const inputClass =
  "h-10 w-full rounded-lg border bg-muted px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 aria-invalid:border-destructive";
