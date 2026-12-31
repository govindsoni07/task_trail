import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Clock, Search } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";

import { AppShell } from "@/components/AppShell";
import { Avatar } from "@/components/Avatar";
import { inputClass, Notice, PriorityTag } from "@/components/tasks/TaskBits";
import { formatDeadline, formatWaiting } from "@/lib/format";
import { getTaskSummary, listTasks, type Status, type TaskRow } from "@/lib/tasks";
import { cn } from "@/lib/utils";

const FILTERS = [
  { key: "all", label: "All", matches: () => true },
  { key: "resubmitted", label: "Resubmitted", matches: (t: TaskRow) => (t.attempt_no ?? 1) > 1 },
  { key: "high", label: "High priority", matches: (t: TaskRow) => t.priority === "high" || t.priority === "urgent" },
];

const QUEUE = { status: ["submitted"] satisfies Status[], page_size: 100 };

const oldestFirst = (a: TaskRow, b: TaskRow) => (a.submitted_at ?? "").localeCompare(b.submitted_at ?? "");

/** The supervisor's home page: proof waiting for their review, longest wait first. */
export default function ReviewQueuePage() {
  const [filterKey, setFilterKey] = useState("all");
  const [search, setSearch] = useState("");
  const queue = useQuery({ queryKey: ["tasks", QUEUE], queryFn: () => listTasks(QUEUE), refetchInterval: 60_000 });
  const summary = useQuery({ queryKey: ["tasks", "summary"], queryFn: getTaskSummary });

  const waiting = [...(queue.data?.results ?? [])].sort(oldestFirst);
  const filter = FILTERS.find((f) => f.key === filterKey) ?? FILTERS[0];
  const text = search.trim().toLowerCase();
  const shown = waiting.filter(
    (t) => filter.matches(t) && `${t.title} ${t.assigned_to?.full_name ?? ""}`.toLowerCase().includes(text),
  );
  const count = queue.data?.count ?? 0;
  const totals = summary.data?.totals;

  return (
    <AppShell
      title="Review queue"
      subtitle={queue.data && `${count} ${count === 1 ? "submission is" : "submissions are"} waiting for you`}
    >
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-5">
        <Stat label="Waiting for review" value={queue.data?.count} />
        <Stat label="Sent back to workers" value={totals?.rejected} />
        <Stat label="Awaiting final approval" value={totals?.awaiting_final} />
        <Stat label="Approved" value={totals?.done} />
      </dl>

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative w-full sm:max-w-64">
          <span className="sr-only">Search by task or worker</span>
          <Search className="absolute top-3 left-3 size-4 text-muted-foreground" />
          <input
            type="search"
            placeholder="Search by task or worker"
            className={cn(inputClass, "pl-9")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <div className="flex gap-2 overflow-x-auto" role="group" aria-label="Filter">
          {FILTERS.map(({ key, label, matches }) => (
            <button
              key={key}
              type="button"
              aria-pressed={key === filterKey}
              onClick={() => setFilterKey(key)}
              className={cn(
                "h-9 rounded-full border px-4 text-sm whitespace-nowrap",
                key === filterKey && "border-primary bg-primary/15 font-medium text-link",
              )}
            >
              {label} · {waiting.filter(matches).length}
            </button>
          ))}
        </div>
      </div>

      {queue.isPending ? (
        <Notice>Loading the queue…</Notice>
      ) : queue.isError ? (
        <Notice onRetry={() => queue.refetch()}>Couldn't load the queue.</Notice>
      ) : waiting.length === 0 ? (
        <Notice>All caught up. New proof shows up here when a worker sends it.</Notice>
      ) : shown.length === 0 ? (
        <Notice>No submissions match this filter.</Notice>
      ) : (
        <ul className="overflow-hidden rounded-2xl border bg-card">
          {shown.map((task) => (
            <li key={task.id} className="border-t first:border-t-0">
              <QueueRow task={task} />
            </li>
          ))}
        </ul>
      )}
    </AppShell>
  );
}

function Stat({ label, value }: { label: string; value?: number }) {
  return (
    <div className="flex flex-col gap-2 rounded-2xl border bg-card p-4 lg:p-5">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-3xl font-semibold tabular-nums">{value ?? "–"}</dd>
    </div>
  );
}

/** The whole row is one link, in columns on a desktop and stacked on a phone. */
function QueueRow({ task }: { task: TaskRow }) {
  const worker = task.assigned_to?.full_name ?? "Unassigned";
  return (
    <Link
      to={`/tasks/${task.id}/review`}
      className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-4 py-3 text-sm outline-none hover:bg-accent/50 focus-visible:bg-accent lg:grid-cols-[2fr_1.5fr_1.2fr_6rem_6rem_5rem_1rem] lg:py-4"
    >
      <span className="font-medium wrap-anywhere">{task.title}</span>
      <span className="col-start-1 flex items-center gap-2 lg:col-start-auto">
        <Avatar name={worker} />
        {worker}
      </span>
      <span className="col-start-1 text-muted-foreground lg:col-start-auto">{formatDeadline(task.submitted_at)}</span>
      <span className={cn("col-start-1 lg:col-start-auto", (task.attempt_no ?? 1) > 1 && "text-status-review")}>
        Attempt {task.attempt_no}
      </span>
      <span className="col-start-2 row-start-2 flex items-center gap-1.5 whitespace-nowrap lg:col-start-auto lg:row-start-auto">
        <Clock aria-label="Waiting" className="size-4 text-muted-foreground" />
        {task.submitted_at && formatWaiting(task.submitted_at)}
      </span>
      <span className="col-start-2 row-start-1 justify-self-end lg:col-start-auto lg:row-start-auto lg:justify-self-start">
        <PriorityTag priority={task.priority} />
      </span>
      <ChevronRight className="hidden size-4 text-muted-foreground lg:block" />
    </Link>
  );
}
