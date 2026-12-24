import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Link } from "react-router-dom";

import { Avatar } from "@/components/Avatar";
import { type Counts, listTasks, type SupervisorCounts, type WorkerCounts } from "@/lib/tasks";
import { cn } from "@/lib/utils";
import { Deadline, PriorityTag, StatusBadge } from "./TaskBits";

const GRID =
  "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 lg:grid-cols-[minmax(0,1fr)_6rem_4rem_5rem_7rem_5rem_11rem]";

/** Supervisors, then their workers, then each worker's tasks. A level loads only when it is opened. */
export function BySupervisor({ groups }: { groups: SupervisorCounts[] }) {
  return (
    <div className="overflow-hidden rounded-2xl border bg-card text-sm">
      <div
        className={cn(GRID, "hidden bg-muted px-4 py-3 text-xs uppercase tracking-wide text-muted-foreground lg:grid")}
      >
        <span>Supervisor / worker</span>
        <span>Team</span>
        <span>Open</span>
        <span>In review</span>
        <span>Awaiting final</span>
        <span>Overdue</span>
        <span>Done</span>
      </div>
      {groups.map((group) => (
        <SupervisorRow key={group.supervisor?.id ?? "none"} group={group} />
      ))}
    </div>
  );
}

function SupervisorRow({ group }: { group: SupervisorCounts }) {
  const [open, setOpen] = useState(false);
  const count = group.workers.length;
  return (
    <div className="border-t first:border-t-0 lg:first:border-t">
      <Row
        name={group.supervisor?.full_name ?? "No supervisor"}
        role={group.supervisor ? "Supervisor" : "Workers without a supervisor"}
        size={`${count} ${count === 1 ? "worker" : "workers"}`}
        counts={group.counts}
        open={open}
        onToggle={() => setOpen(!open)}
      />
      {open &&
        (count > 0 ? (
          group.workers.map((worker) => <WorkerRow key={worker.id} worker={worker} />)
        ) : (
          <p className="border-t bg-accent/40 py-3 pl-14 text-muted-foreground">No workers yet.</p>
        ))}
    </div>
  );
}

function WorkerRow({ worker }: { worker: WorkerCounts }) {
  const [open, setOpen] = useState(false);
  const { total, rejected, escalated } = worker.counts;
  return (
    <div className="border-t bg-accent/40">
      <Row
        nested
        name={worker.full_name}
        role="Worker"
        size={`${total} ${total === 1 ? "task" : "tasks"}`}
        counts={worker.counts}
        open={open}
        onToggle={() => setOpen(!open)}
        flags={
          <>
            {rejected > 0 && <Flagged className="bg-status-rejected/15 text-status-rejected">{rejected} rejected</Flagged>}
            {escalated > 0 && (
              <Flagged className="bg-status-escalated/15 text-status-escalated">{escalated} escalated</Flagged>
            )}
          </>
        }
      />
      {open && <WorkerTasks workerId={worker.id} />}
    </div>
  );
}

function Flagged({ className, children }: { className: string; children: ReactNode }) {
  return <span className={cn("rounded-full px-2 py-0.5 text-xs whitespace-nowrap", className)}>{children}</span>;
}

type RowProps = {
  name: string;
  role: string;
  size: string;
  counts: Counts;
  open: boolean;
  onToggle: () => void;
  nested?: boolean;
  flags?: ReactNode;
};

function Row({ name, role, size, counts, open, onToggle, nested = false, flags }: RowProps) {
  const Chevron = open ? ChevronDown : ChevronRight;
  const percent = counts.total ? Math.round((counts.done / counts.total) * 100) : 0;
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className={cn(GRID, "w-full px-4 py-3 text-left outline-none hover:bg-accent focus-visible:bg-accent")}
    >
      <span className={cn("flex min-w-0 items-center gap-3", nested && "pl-5 lg:pl-8")}>
        <Chevron className="size-4 shrink-0 text-muted-foreground" />
        <Avatar name={name} />
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
            {name}
            {flags}
          </span>
          <span className="block text-xs text-muted-foreground">
            {role}
            <span className="lg:hidden"> · {size}</span>
          </span>
        </span>
      </span>
      <span className="hidden text-muted-foreground lg:block">{size}</span>
      <Count value={counts.open} />
      <Count value={counts.in_review} />
      <Count value={counts.awaiting_final} />
      <Count value={counts.overdue} danger />
      <span className="flex items-center gap-3">
        <span className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-muted lg:block">
          <span className="block h-full rounded-full bg-status-approved" style={{ width: `${percent}%` }} />
        </span>
        <span className="text-xs text-muted-foreground tabular-nums">
          {counts.done}/{counts.total}
          <span className="lg:hidden"> done</span>
        </span>
      </span>
      {counts.overdue > 0 && (
        <span className="col-span-2 pl-15 text-xs text-status-rejected lg:hidden">{counts.overdue} overdue</span>
      )}
    </button>
  );
}

function Count({ value, danger = false }: { value: number; danger?: boolean }) {
  return (
    <span
      className={cn(
        "hidden tabular-nums lg:block",
        value === 0 && "text-muted-foreground",
        danger && value > 0 && "font-medium text-status-rejected",
      )}
    >
      {value}
    </span>
  );
}

const PAGE_SIZE = 20;

function WorkerTasks({ workerId }: { workerId: number }) {
  const query = { assigned_to: workerId, page_size: PAGE_SIZE };
  const { data, isPending, isError } = useQuery({ queryKey: ["tasks", query], queryFn: () => listTasks(query) });

  if (isPending) return <p className="border-t bg-background py-3 pl-14 text-muted-foreground">Loading tasks…</p>;
  if (isError) return <p className="border-t bg-background py-3 pl-14 text-destructive">Couldn't load these tasks.</p>;
  if (data.count === 0) return <p className="border-t bg-background py-3 pl-14 text-muted-foreground">No tasks yet.</p>;

  return (
    <ul className="bg-background">
      {data.results.map((task) => (
        <li key={task.id} className="border-t">
          <Link
            to={`/tasks/${task.id}`}
            className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3 pr-4 pl-14 outline-none hover:bg-accent/50 focus-visible:bg-accent/50 lg:pl-23"
          >
            <span className="w-full min-w-0 font-medium wrap-anywhere lg:w-auto lg:flex-1">{task.title}</span>
            <span className="lg:w-32">
              <StatusBadge status={task.status} />
            </span>
            <span className="lg:w-20">
              <PriorityTag priority={task.priority} />
            </span>
            <span className="text-xs lg:w-52">
              <Deadline task={task} />
            </span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {task.checklist_done} / {task.checklist_total}
            </span>
          </Link>
        </li>
      ))}
      {data.count > PAGE_SIZE && (
        <li className="border-t py-3 pl-14 lg:pl-23">
          <Link to={`/tasks?view=all&assigned_to=${workerId}`} className="text-link hover:underline">
            See all {data.count} tasks
          </Link>
        </li>
      )}
    </ul>
  );
}
