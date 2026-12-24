import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ListChecks, Plus, Search, Users } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";

import { useAuth } from "@/auth/AuthContext";
import { AppShell } from "@/components/AppShell";
import { BySupervisor } from "@/components/tasks/BySupervisor";
import { inputClass, Notice } from "@/components/tasks/TaskBits";
import { TaskTable } from "@/components/tasks/TaskTable";
import { Button, buttonVariants } from "@/components/ui/button";
import { getTaskSummary, listTasks, listWorkers, STATUS_TABS } from "@/lib/tasks";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 20;

/** Tasks for managers, admins and supervisors. The view, tab, filters and page live in the URL. */
export default function TasksPage() {
  const { me } = useAuth();
  const [params, setParams] = useSearchParams();
  const canManage = me?.role === "manager" || me?.role === "admin";

  const view = canManage && params.get("view") !== "all" ? "supervisor" : "all";
  const tab = (view === "all" && STATUS_TABS.find((t) => t.key === params.get("status"))) || STATUS_TABS[0];
  const page = Math.max(1, Number(params.get("page")) || 1);
  const filter = (name: string) => params.get(name) ?? "";
  const query = {
    status: tab.statuses,
    search: filter("search"),
    supervisor: filter("supervisor"),
    assigned_to: filter("assigned_to"),
    priority: filter("priority"),
    page,
    page_size: PAGE_SIZE,
  };

  const summary = useQuery({ queryKey: ["tasks", "summary"], queryFn: getTaskSummary });
  const workers = useQuery({ queryKey: ["users", "workers"], queryFn: listWorkers, enabled: view === "all" });
  const tasks = useQuery({
    queryKey: ["tasks", query],
    queryFn: () => listTasks(query),
    enabled: view === "all",
    placeholderData: keepPreviousData,
  });

  /** Changes the URL. Any change except paging goes back to page 1. */
  function update(changes: Record<string, string>, replace = false) {
    const next = new URLSearchParams(params);
    if (!("page" in changes)) next.delete("page");
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next, { replace });
  }

  const totals = summary.data?.totals;
  const supervisors = summary.data?.supervisors.flatMap((g) => g.supervisor ?? []) ?? [];
  const pages = Math.max(1, Math.ceil((tasks.data?.count ?? 0) / PAGE_SIZE));

  return (
    <AppShell title="Tasks" subtitle={totals && `${totals.open} open · ${totals.total} in total`}>
      <div className="flex gap-6 overflow-x-auto border-b" role="group" aria-label="Status">
        {STATUS_TABS.map(({ key, label, count }) => (
          <button
            key={key}
            type="button"
            aria-pressed={key === tab.key}
            onClick={() => update({ view: key === "all" ? view : "all", status: key === "all" ? "" : key })}
            className={cn(
              "flex items-center gap-2 border-b-2 border-transparent pb-3 text-sm font-medium whitespace-nowrap text-muted-foreground hover:text-foreground",
              key === tab.key && "border-primary text-foreground",
            )}
          >
            {label}
            {totals && <span className="rounded-full bg-secondary px-2 py-0.5 text-xs">{totals[count]}</span>}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {canManage && (
          <div className="flex rounded-lg border bg-muted p-1" role="group" aria-label="View">
            {[
              { key: "supervisor", label: "By supervisor", icon: Users },
              { key: "all", label: "All tasks", icon: ListChecks },
            ].map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                aria-pressed={view === key}
                onClick={() => setParams(key === "all" ? { view: "all" } : {})}
                className={cn(
                  "flex h-8 items-center gap-1.5 rounded-md px-3 text-sm text-muted-foreground",
                  view === key && "bg-card text-foreground shadow-sm",
                )}
              >
                <Icon className="size-4" />
                {label}
              </button>
            ))}
          </div>
        )}
        {view === "all" && (
          <>
            <label className="relative min-w-48 flex-1 sm:max-w-64">
              <span className="sr-only">Search tasks</span>
              <Search className="absolute top-3 left-3 size-4 text-muted-foreground" />
              <input
                type="search"
                placeholder="Search tasks"
                className={cn(inputClass, "pl-9")}
                value={filter("search")}
                onChange={(e) => update({ search: e.target.value }, true)}
              />
            </label>
            {canManage && (
              <FilterSelect
                label="Supervisor"
                value={filter("supervisor")}
                onChange={(supervisor) => update({ supervisor })}
                options={supervisors.map((s) => [String(s.id), s.full_name])}
              />
            )}
            <FilterSelect
              label="Assignee"
              value={filter("assigned_to")}
              onChange={(assigned_to) => update({ assigned_to })}
              options={(workers.data ?? []).map((w) => [String(w.id), w.full_name])}
            />
            <FilterSelect
              label="Priority"
              value={filter("priority")}
              onChange={(priority) => update({ priority })}
              options={[
                ["urgent", "Urgent"],
                ["high", "High"],
                ["medium", "Medium"],
                ["low", "Low"],
              ]}
            />
          </>
        )}
        {canManage && (
          <Link to="/tasks/new" className={cn(buttonVariants({ size: "lg" }), "ml-auto h-10 px-4")}>
            <Plus /> New task
          </Link>
        )}
      </div>

      {view === "supervisor" &&
        (summary.isPending ? (
          <Notice>Loading supervisors…</Notice>
        ) : summary.isError ? (
          <Notice onRetry={() => summary.refetch()}>Couldn't load the task counts.</Notice>
        ) : summary.data.supervisors.length === 0 ? (
          <Notice>No supervisors or workers in your team yet.</Notice>
        ) : (
          <>
            <BySupervisor groups={summary.data.supervisors} />
            <p className="text-xs text-muted-foreground">Supervisors with overdue, rejected or escalated tasks come first.</p>
          </>
        ))}

      {view === "all" &&
        (tasks.isPending ? (
          <Notice>Loading tasks…</Notice>
        ) : tasks.isError ? (
          <Notice onRetry={() => (page > 1 ? update({ page: "" }) : tasks.refetch())}>Couldn't load the tasks.</Notice>
        ) : tasks.data.count === 0 ? (
          <Notice>No tasks match this view.</Notice>
        ) : (
          <>
            <TaskTable tasks={tasks.data.results} />
            <div className="flex items-center justify-between text-sm text-muted-foreground">
              <span>
                Page {page} of {pages} · {tasks.data.count} {tasks.data.count === 1 ? "task" : "tasks"}
              </span>
              <span className="flex gap-2">
                <Button variant="outline" size="lg" disabled={page <= 1} onClick={() => update({ page: String(page - 1) })}>
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  disabled={!tasks.data.next}
                  onClick={() => update({ page: String(page + 1) })}
                >
                  Next
                </Button>
              </span>
            </div>
          </>
        ))}
    </AppShell>
  );
}

type FilterSelectProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: [value: string, label: string][];
};

function FilterSelect({ label, value, onChange, options }: FilterSelectProps) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cn(inputClass, "w-auto max-w-44", !value && "text-muted-foreground")}
    >
      <option value="">{label}: all</option>
      {options.map(([key, text]) => (
        <option key={key} value={key}>
          {text}
        </option>
      ))}
    </select>
  );
}
