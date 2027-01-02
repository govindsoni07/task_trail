import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { useState } from "react";

import { useAuth } from "@/auth/AuthContext";
import { PersonDialog } from "@/components/admin/PersonDialog";
import { AppShell } from "@/components/AppShell";
import { Avatar } from "@/components/Avatar";
import { InvitePeople } from "@/components/InvitePeople";
import { inputClass, Notice } from "@/components/tasks/TaskBits";
import { filterPeople, listPeople, listTeams, ROLE_OPTIONS } from "@/lib/admin";
import { cn } from "@/lib/utils";

const grid = "md:grid md:grid-cols-[minmax(0,2fr)_7rem_minmax(0,1.2fr)_minmax(0,1.2fr)_5rem_1rem] md:items-center md:gap-4";

/** Every person in every team. Choosing one opens what an admin can change about them. */
export default function PeoplePage() {
  const { me } = useAuth();
  const people = useQuery({ queryKey: ["users", "all"], queryFn: listPeople });
  const teams = useQuery({ queryKey: ["teams"], queryFn: listTeams });
  const [filter, setFilter] = useState({ search: "", role: "", team: "", status: "" });
  const [openId, setOpenId] = useState<number | null>(null);

  const all = people.data ?? [];
  const shown = filterPeople(all, filter);
  const open = all.find((p) => p.id === openId);
  const nameOf = (id: number | null) => all.find((p) => p.id === id)?.full_name;

  const choose = (key: "role" | "team" | "status", label: string, options: { value: string; label: string }[]) => (
    <select
      aria-label={label}
      className={cn(inputClass, "sm:w-44")}
      value={filter[key]}
      onChange={(e) => setFilter({ ...filter, [key]: e.target.value })}
    >
      <option value="">{label}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );

  return (
    <AppShell title="People" subtitle={`${all.filter((p) => p.is_active).length} active, ${all.filter((p) => !p.is_active).length} turned off`}>
      <div className="grid grid-cols-2 gap-2 sm:flex">
        <input
          type="search"
          aria-label="Search people"
          placeholder="Search by name or email"
          className={cn(inputClass, "col-span-2 sm:flex-1")}
          value={filter.search}
          onChange={(e) => setFilter({ ...filter, search: e.target.value })}
        />
        {choose("role", "All roles", ROLE_OPTIONS)}
        {choose("team", "All teams", (teams.data ?? []).map((t) => ({ value: String(t.id), label: t.name })))}
        {choose("status", "On and off", [
          { value: "on", label: "Active" },
          { value: "off", label: "Turned off" },
        ])}
      </div>

      {people.isError ? (
        <Notice onRetry={() => people.refetch()}>Couldn't load the people.</Notice>
      ) : people.isPending ? (
        <Notice>Loading the people…</Notice>
      ) : shown.length === 0 ? (
        <Notice>Nobody matches these filters.</Notice>
      ) : (
        <div className="overflow-hidden rounded-2xl border bg-card">
          <div className={cn("hidden border-b px-4 py-3 text-xs text-muted-foreground", grid)} aria-hidden>
            <span>Name</span>
            <span>Role</span>
            <span>Team</span>
            <span>Supervisor</span>
            <span>Login</span>
          </div>
          <ul className="divide-y">
            {shown.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => setOpenId(p.id)}
                  className={cn(
                    "flex w-full items-center gap-3 px-4 py-3 text-left text-sm outline-none hover:bg-accent/50 focus-visible:bg-accent",
                    grid,
                    !p.is_active && "text-muted-foreground",
                  )}
                >
                  <span className="flex min-w-0 flex-1 items-center gap-3">
                    <Avatar name={p.full_name} />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {p.full_name}
                        {p.id === me?.id && " (you)"}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">{p.email}</span>
                      <span className="block truncate text-xs text-muted-foreground md:hidden">
                        <span className="capitalize">{p.role}</span>
                        {p.team && `, ${p.team.name}`}
                      </span>
                    </span>
                  </span>
                  <span className="hidden capitalize md:block">{p.role}</span>
                  <span className="hidden truncate md:block">{p.team?.name ?? "All teams"}</span>
                  <span className="hidden truncate text-muted-foreground md:block">{nameOf(p.supervisor) ?? "–"}</span>
                  <span className={cn("shrink-0 text-xs font-medium", p.is_active ? "text-status-approved" : "text-status-rejected")}>
                    {p.is_active ? "Active" : "Off"}
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {teams.data && teams.data.length > 0 && <InvitePeople teams={teams.data} canInviteManagers />}
      {open && teams.data && (
        <PersonDialog
          key={open.id}
          person={open}
          people={all}
          teams={teams.data}
          isMe={open.id === me?.id}
          onClose={() => setOpenId(null)}
        />
      )}
    </AppShell>
  );
}
