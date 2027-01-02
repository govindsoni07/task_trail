import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { Link } from "react-router-dom";

import { useAuth } from "@/auth/AuthContext";
import { AppShell } from "@/components/AppShell";
import { InvitePeople } from "@/components/InvitePeople";
import { Notice } from "@/components/tasks/TaskBits";
import { buttonVariants } from "@/components/ui/button";
import { getTaskSummary, STATUS_TABS } from "@/lib/tasks";
import { cn } from "@/lib/utils";

/** Home page for managers and admins: how many tasks are in each state, and invites for new people. */
export default function DashboardPage({ title }: { title: string }) {
  const { me } = useAuth();
  const summary = useQuery({ queryKey: ["tasks", "summary"], queryFn: getTaskSummary });

  return (
    <AppShell title={title} subtitle={me?.team?.name ?? "All teams"}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Welcome, {me?.full_name}.</p>
        <Link to="/tasks/new" className={cn(buttonVariants({ size: "lg" }), "px-4")}>
          <Plus /> New task
        </Link>
      </div>
      {summary.data ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          {STATUS_TABS.map(({ key, label, count }) => (
            <Link
              key={key}
              to={`/tasks?view=all&status=${key}`}
              className="flex flex-col gap-1 rounded-2xl border bg-card p-4 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="text-3xl font-semibold tabular-nums">{summary.data.totals[count]}</span>
              <span className="text-sm text-muted-foreground">{label}</span>
            </Link>
          ))}
        </div>
      ) : summary.isError ? (
        <Notice onRetry={() => summary.refetch()}>Couldn't load the task counts.</Notice>
      ) : (
        <Notice>Loading the task counts…</Notice>
      )}
      {me?.role === "manager" && me.team && <InvitePeople teams={[me.team]} />}
    </AppShell>
  );
}
