import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { useAuth } from "@/auth/AuthContext";
import { AppShell } from "@/components/AppShell";
import { Notice } from "@/components/tasks/TaskBits";
import { TaskCard } from "@/components/tasks/TaskCard";
import { listTasks, type Status, type TaskRow } from "@/lib/tasks";
import { cn } from "@/lib/utils";

const TABS = [
  { key: "todo", label: "To do", statuses: ["rejected", "in_progress", "open", "locked"] },
  { key: "submitted", label: "Submitted", statuses: ["submitted", "supervisor_approved", "escalated"] },
  { key: "rejected", label: "Rejected", statuses: ["rejected"] },
  { key: "done", label: "Done", statuses: ["approved"] },
] satisfies { key: string; label: string; statuses: Status[] }[];

const byDeadline = (a: TaskRow, b: TaskRow) =>
  (a.deadline ? Date.parse(a.deadline) : Infinity) - (b.deadline ? Date.parse(b.deadline) : Infinity) || a.id - b.id;

/** The worker's home page: their own tasks, most urgent first. */
export default function WorkerTasksPage() {
  const { me } = useAuth();
  const [tabKey, setTabKey] = useState("todo");
  const tab = TABS.find((t) => t.key === tabKey) ?? TABS[0];

  return (
    <AppShell title="My tasks" subtitle={me && `Hello, ${me.full_name.split(" ")[0]}`}>
      <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Status">
        {TABS.map((t) => (
          <TabChip
            key={t.key}
            label={t.label}
            statuses={t.statuses}
            active={t.key === tab.key}
            onClick={() => setTabKey(t.key)}
          />
        ))}
      </div>
      <TabTasks key={tab.key} statuses={tab.statuses} />
    </AppShell>
  );
}

const tabQuery = (statuses: Status[]) => ({ status: statuses, page_size: 100 });

function useTab(statuses: Status[]) {
  const query = tabQuery(statuses);
  return useQuery({ queryKey: ["tasks", query], queryFn: () => listTasks(query) });
}

type TabChipProps = { label: string; statuses: Status[]; active: boolean; onClick: () => void };

function TabChip({ label, statuses, active, onClick }: TabChipProps) {
  const { data } = useTab(statuses);
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "h-9 rounded-full border px-4 text-sm whitespace-nowrap",
        active && "border-primary bg-primary/15 font-medium text-link",
      )}
    >
      {label}
      {data && ` · ${data.count}`}
    </button>
  );
}

function TabTasks({ statuses }: { statuses: Status[] }) {
  const { data, isPending, isError, refetch } = useTab(statuses);
  if (isPending) return <Notice>Loading your tasks…</Notice>;
  if (isError) return <Notice onRetry={() => refetch()}>Couldn't load your tasks.</Notice>;
  if (data.count === 0) return <Notice>Nothing here right now.</Notice>;

  const tasks = [...data.results].sort(byDeadline);
  const urgent = tasks.filter((t) => t.status === "rejected" || t.is_overdue);
  const rest = tasks.filter((t) => !urgent.includes(t));
  return (
    <>
      <Group title="Needs attention" tasks={urgent} danger />
      <Group title={urgent.length > 0 ? "Everything else" : ""} tasks={rest} />
    </>
  );
}

function Group({ title, tasks, danger = false }: { title: string; tasks: TaskRow[]; danger?: boolean }) {
  if (tasks.length === 0) return null;
  return (
    <section className="flex flex-col gap-3">
      {title && (
        <h2
          className={cn(
            "text-xs font-medium tracking-wider uppercase",
            danger ? "text-status-rejected" : "text-muted-foreground",
          )}
        >
          {title}
        </h2>
      )}
      <div className="grid gap-3 lg:grid-cols-2">
        {tasks.map((task) => (
          <TaskCard key={task.id} task={task} />
        ))}
      </div>
    </section>
  );
}
