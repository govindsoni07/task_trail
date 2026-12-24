import { Clock, Lock } from "lucide-react";
import { Link } from "react-router-dom";

import { type TaskRow, waitingOn } from "@/lib/tasks";
import { cn } from "@/lib/utils";
import { Deadline, PriorityTag, StatusBadge } from "./TaskBits";

/** One task on a phone. Used by the worker's list and by the staff list on small screens. */
export function TaskCard({ task, showWorker = false }: { task: TaskRow; showWorker?: boolean }) {
  const waiting = waitingOn(task);
  return (
    <Link
      to={`/tasks/${task.id}`}
      className="flex flex-col gap-3 rounded-2xl border bg-card p-4 outline-none hover:border-ring focus-visible:border-ring"
    >
      <div className="flex items-start justify-between gap-3">
        <span className={cn("font-semibold wrap-anywhere", task.status === "locked" && "text-muted-foreground")}>{task.title}</span>
        <StatusBadge status={task.status} />
      </div>
      <div className="flex items-center gap-2 text-sm">
        <Clock className="size-4 shrink-0 text-muted-foreground" />
        <Deadline task={task} />
      </div>
      {task.status === "locked" && waiting.length > 0 && (
        <p className="flex items-center gap-2 text-sm wrap-anywhere text-muted-foreground">
          <Lock className="size-4 shrink-0" />
          Waiting on: {waiting.map((t) => t.title).join(", ")}
        </p>
      )}
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <PriorityTag priority={task.priority} />
        <span>
          {showWorker && `${task.assigned_to?.full_name ?? "Unassigned"} · `}
          {task.checklist_done} of {task.checklist_total} steps
        </span>
      </div>
    </Link>
  );
}
