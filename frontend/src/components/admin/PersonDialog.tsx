import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, type ReactNode, useState } from "react";

import type { Role } from "@/auth/roles";
import { inputClass } from "@/components/tasks/TaskBits";
import { Button } from "@/components/ui/button";
import { removePerson, ROLE_OPTIONS, setPassword, supervisorsOf, type Team, updatePerson } from "@/lib/admin";
import { apiErrors, type UserRow } from "@/lib/tasks";
import { ConfirmButton } from "./ConfirmButton";
import { Modal } from "./Modal";

type Props = { person: UserRow; people: UserRow[]; teams: Team[]; isMe: boolean; onClose: () => void };

/** Everything an admin can do to one person. */
export function PersonDialog({ person, people, teams, isMe, onClose }: Props) {
  const queryClient = useQueryClient();
  // Moving someone also changes team counts, task reviewers and the activity log.
  const reload = () => queryClient.invalidateQueries({ predicate: ({ queryKey }) => queryKey[0] !== "invite" });

  const [name, setName] = useState(person.full_name);
  const [role, setRole] = useState(person.role as Role);
  const [team, setTeam] = useState(person.team?.id ?? null);
  const [supervisor, setSupervisor] = useState(person.supervisor);
  const [newPassword, setNewPassword] = useState("");

  const save = useMutation({
    mutationFn: () =>
      updatePerson(person.id, {
        full_name: name.trim(),
        role,
        team: role === "admin" ? null : team,
        supervisor: role === "worker" ? supervisor : null,
      }),
    onSuccess: () => reload().then(onClose),
  });
  const turn = useMutation({
    mutationFn: () => updatePerson(person.id, { is_active: !person.is_active }),
    onSuccess: reload,
  });
  const password = useMutation({
    mutationFn: () => setPassword(person.id, newPassword),
    onSuccess: () => {
      setNewPassword("");
      reload();
    },
  });
  const remove = useMutation({ mutationFn: () => removePerson(person.id), onSuccess: () => reload().then(onClose) });

  const supervisors = supervisorsOf(people, team).filter((s) => s.id !== person.id);
  const errors: Record<string, string> = save.isError ? apiErrors(save.error) : {};

  function handleSave(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }

  return (
    <Modal title={person.full_name} onClose={onClose}>
      <p className="-mt-4 text-sm wrap-anywhere text-muted-foreground">{person.email}</p>
      <form onSubmit={handleSave} className="flex flex-col gap-4">
        <Field label="Name" error={errors.full_name}>
          <input className={inputClass} required maxLength={200} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Role" error={errors.role}>
            <select
              className={inputClass}
              value={role}
              disabled={isMe}
              onChange={(e) => setRole(e.target.value as Role)}
            >
              {ROLE_OPTIONS.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          {role !== "admin" && (
            <Field label="Team" error={errors.team}>
              <select
                className={inputClass}
                required
                value={team ?? ""}
                onChange={(e) => {
                  setTeam(Number(e.target.value) || null);
                  setSupervisor(null); // supervisors belong to one team
                }}
              >
                <option value="">Choose a team</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>
        {role === "worker" && (
          <Field label="Supervisor" error={errors.supervisor}>
            <select
              className={inputClass}
              required
              value={supervisors.some((s) => s.id === supervisor) ? supervisor! : ""}
              onChange={(e) => setSupervisor(Number(e.target.value) || null)}
            >
              <option value="">{supervisors.length ? "Choose a supervisor" : "This team has no supervisor yet"}</option>
              {supervisors.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name}
                </option>
              ))}
            </select>
          </Field>
        )}
        {errors.form && <ErrorText>{errors.form}</ErrorText>}
        <Button type="submit" size="lg" className="h-10" disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Save changes"}
        </Button>
      </form>

      {!isMe && (
        <>
          {person.role !== "admin" && (
            <form
              className="flex flex-col gap-2 border-t pt-5"
              onSubmit={(e) => {
                e.preventDefault();
                password.mutate();
              }}
            >
              <Field label="New password (8 or more characters)">
                <div className="flex gap-2">
                  <input
                    className={inputClass}
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    maxLength={72}
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      password.reset();
                    }}
                  />
                  <Button type="submit" variant="outline" size="lg" className="h-10 px-4" disabled={password.isPending}>
                    Set
                  </Button>
                </div>
              </Field>
              {password.isSuccess && (
                <p role="status" className="text-sm text-status-approved">
                  Password changed. Tell {person.full_name} the new one.
                </p>
              )}
              {password.isError && <ErrorText>{Object.values(apiErrors(password.error))[0]}</ErrorText>}
            </form>
          )}
          <div className="flex flex-col gap-3 border-t pt-5">
            <div className="flex items-center justify-between gap-4">
              <p className="text-sm text-muted-foreground">
                {person.is_active ? "Turn off to stop them logging in. You can undo it." : "They can't log in right now."}
              </p>
              <Button variant="outline" size="lg" className="px-3" disabled={turn.isPending} onClick={() => turn.mutate()}>
                {person.is_active ? "Turn off" : "Turn on"}
              </Button>
            </div>
            {turn.isError && <ErrorText>{Object.values(apiErrors(turn.error))[0]}</ErrorText>}
            <ConfirmButton
              label="Remove person"
              question={`Delete ${person.full_name}'s login for good? Work they already sent in stays. Their unfinished tasks will have nobody assigned.`}
              yes="Yes, remove"
              busy={remove.isPending}
              onConfirm={() => remove.mutate()}
            />
            {remove.isError && <ErrorText>{Object.values(apiErrors(remove.error))[0]}</ErrorText>}
          </div>
        </>
      )}
    </Modal>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm">
      {label}
      {children}
      {error && <ErrorText>{error}</ErrorText>}
    </label>
  );
}

function ErrorText({ children }: { children: ReactNode }) {
  return (
    <span role="alert" className="text-sm text-destructive">
      {children}
    </span>
  );
}
