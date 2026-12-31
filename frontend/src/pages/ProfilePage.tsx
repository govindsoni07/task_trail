import { useQuery } from "@tanstack/react-query";
import { ChevronRight, KeyRound, LogOut, UserRound, Users } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

import { useAuth } from "@/auth/AuthContext";
import { AppShell } from "@/components/AppShell";
import { initials } from "@/lib/format";
import { listTasks, type Status } from "@/lib/tasks";

const COUNTS: { label: string; statuses: Status[] }[] = [
  { label: "To do", statuses: ["locked", "open", "in_progress", "rejected"] },
  { label: "In review", statuses: ["submitted", "supervisor_approved", "escalated"] },
  { label: "Done", statuses: ["approved"] },
];

const rowClass = "flex items-center gap-3 px-4 py-4 text-sm";

/** Who is logged in, their task counts, and where to change the password or log out. */
export default function ProfilePage() {
  const { me, signOut } = useAuth();
  const navigate = useNavigate();
  if (!me) return null;

  async function handleLogout() {
    await signOut();
    navigate("/login", { replace: true });
  }

  return (
    <AppShell title="Profile">
      <div className="flex w-full max-w-xl flex-col gap-4">
        <section className="flex items-center gap-4 rounded-2xl border bg-card p-5">
          <span
            aria-hidden
            className="grid size-14 shrink-0 place-items-center rounded-full border border-primary/40 bg-primary/15 text-lg font-medium text-link"
          >
            {initials(me.full_name)}
          </span>
          <div className="min-w-0">
            <h2 className="text-lg font-semibold wrap-anywhere">{me.full_name}</h2>
            <p className="text-sm capitalize">{me.role}</p>
            <p className="text-sm wrap-anywhere text-muted-foreground">{me.email}</p>
          </div>
        </section>

        <section className="flex flex-col gap-2">
          <h3 className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
            {me.role === "worker" ? "Your tasks" : me.role === "admin" ? "All tasks" : "Your team's tasks"}
          </h3>
          <dl className="grid grid-cols-3 gap-3">
            {COUNTS.map((count) => (
              <TaskCount key={count.label} {...count} />
            ))}
          </dl>
        </section>

        <section className="divide-y rounded-2xl border bg-card">
          {me.role === "worker" && (
            <div className={rowClass}>
              <UserRound className="size-5 text-muted-foreground" /> Supervisor
              <span className="ml-auto text-right text-muted-foreground">{me.supervisor?.full_name ?? "None"}</span>
            </div>
          )}
          <div className={rowClass}>
            <Users className="size-5 text-muted-foreground" /> Team
            <span className="ml-auto text-right text-muted-foreground">{me.team?.name ?? "All teams"}</span>
          </div>
          <Link to="/reset-password" className={`${rowClass} rounded-b-2xl hover:bg-accent/50`}>
            <KeyRound className="size-5 text-muted-foreground" /> Change password
            <ChevronRight className="ml-auto size-4 text-muted-foreground" />
          </Link>
        </section>

        <button
          type="button"
          onClick={handleLogout}
          className={`${rowClass} rounded-2xl border bg-card text-status-rejected hover:bg-accent/50`}
        >
          <LogOut className="size-5" /> Log out
        </button>
      </div>
    </AppShell>
  );
}

function TaskCount({ label, statuses }: { label: string; statuses: Status[] }) {
  const query = { status: statuses, page_size: 1 }; // only the total is needed, not the tasks
  const { data } = useQuery({ queryKey: ["tasks", query], queryFn: () => listTasks(query) });
  return (
    <div className="flex flex-col-reverse gap-1 rounded-2xl border bg-card p-4">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-xl font-semibold tabular-nums">{data?.count ?? "–"}</dd>
    </div>
  );
}
