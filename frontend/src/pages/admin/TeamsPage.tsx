import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";

import { ConfirmButton } from "@/components/admin/ConfirmButton";
import { AppShell } from "@/components/AppShell";
import { Card, inputClass, Notice } from "@/components/tasks/TaskBits";
import { Button } from "@/components/ui/button";
import { createTeam, deleteTeam, listPeople, listTeams, type Team, updateTeam } from "@/lib/admin";
import { apiErrors, type UserRow } from "@/lib/tasks";

/** Create, rename and delete teams, and choose who manages each one. */
export default function TeamsPage() {
  const queryClient = useQueryClient();
  const teams = useQuery({ queryKey: ["teams"], queryFn: listTeams });
  const people = useQuery({ queryKey: ["users", "all"], queryFn: listPeople });
  const [name, setName] = useState("");
  const create = useMutation({
    mutationFn: () => createTeam(name.trim()),
    onSuccess: () => {
      setName("");
      return queryClient.invalidateQueries();
    },
  });

  return (
    <AppShell title="Teams" subtitle="Names, managers and new teams">
      <Card title="New team">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate();
          }}
        >
          <input
            className={inputClass}
            aria-label="Team name"
            placeholder="Team name"
            required
            maxLength={200}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Button type="submit" size="lg" className="h-10 px-4" disabled={create.isPending}>
            Create team
          </Button>
        </form>
        {create.isError && <ErrorText error={create.error} />}
        <p className="text-sm text-muted-foreground">After you create a team, invite its manager from People.</p>
      </Card>

      {teams.isError ? (
        <Notice onRetry={() => teams.refetch()}>Couldn't load the teams.</Notice>
      ) : !teams.data ? (
        <Notice>Loading the teams…</Notice>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          {teams.data.map((team) => (
            <TeamCard key={`${team.id}-${team.name}-${team.manager?.id}`} team={team} people={people.data ?? []} />
          ))}
        </div>
      )}
    </AppShell>
  );
}

function TeamCard({ team, people }: { team: Team; people: UserRow[] }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(team.name);
  const [manager, setManager] = useState(team.manager?.id ?? 0);
  const managers = people.filter((p) => p.role === "manager" && p.is_active && p.team?.id === team.id);
  const changed = name.trim() !== team.name || manager !== (team.manager?.id ?? 0);

  const reload = () => queryClient.invalidateQueries();
  const save = useMutation({
    mutationFn: () => updateTeam(team.id, { name: name.trim(), ...(manager ? { manager } : {}) }),
    onSuccess: reload,
  });
  const remove = useMutation({ mutationFn: () => deleteTeam(team.id), onSuccess: reload });

  function handleSave(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }

  return (
    <Card
      title={team.name}
      aside={
        <span className="text-xs whitespace-nowrap text-muted-foreground">
          {team.people} {team.people === 1 ? "person" : "people"}, {team.tasks} {team.tasks === 1 ? "task" : "tasks"}
        </span>
      }
    >
      <form onSubmit={handleSave} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5 text-sm">
          Name
          <input className={inputClass} required maxLength={200} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm">
          Manager
          <select className={inputClass} value={manager} onChange={(e) => setManager(Number(e.target.value))}>
            {!team.manager && <option value={0}>{managers.length ? "Choose a manager" : "No manager in this team yet"}</option>}
            {managers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.full_name}
              </option>
            ))}
          </select>
        </label>
        {save.isError && <ErrorText error={save.error} />}
        <Button type="submit" size="lg" className="w-fit px-4" disabled={!changed || save.isPending}>
          {save.isPending ? "Saving…" : "Save changes"}
        </Button>
      </form>
      {team.people === 0 && team.tasks === 0 && (
        <ConfirmButton
          label="Delete team"
          question={`Delete ${team.name}? This can't be undone.`}
          yes="Yes, delete"
          busy={remove.isPending}
          onConfirm={() => remove.mutate()}
        />
      )}
      {remove.isError && <ErrorText error={remove.error} />}
    </Card>
  );
}

function ErrorText({ error }: { error: unknown }) {
  return (
    <p role="alert" className="text-sm text-destructive">
      {Object.values(apiErrors(error))[0]}
    </p>
  );
}
