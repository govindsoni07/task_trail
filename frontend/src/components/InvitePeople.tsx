import { useMutation, useQuery } from "@tanstack/react-query";
import { Check, Copy } from "lucide-react";
import { useState } from "react";

import { Card, inputClass } from "@/components/tasks/TaskBits";
import { Button } from "@/components/ui/button";
import { createInvite, type Invite, inviteLink } from "@/lib/register";
import { apiErrors, listSupervisors } from "@/lib/tasks";

type Props = { teams: { id: number; name: string }[]; canInviteManagers?: boolean };

/** Makes a link to send to someone, who then registers straight into the team. */
export function InvitePeople({ teams, canInviteManagers = false }: Props) {
  const [teamId, setTeamId] = useState(teams[0].id);
  const team = teams.find((t) => t.id === teamId) ?? teams[0];
  const supervisors = useQuery({ queryKey: ["users", "supervisors", team.id], queryFn: () => listSupervisors(team.id) });
  const [role, setRole] = useState<Invite["role"]>("supervisor");
  const [supervisorId, setSupervisorId] = useState("");
  const [copied, setCopied] = useState(false);

  const invite = useMutation({
    mutationFn: () =>
      createInvite({ team: team.id, role, supervisor: role === "worker" ? Number(supervisorId) : null }),
  });
  const link = invite.data ? inviteLink(invite.data.code) : "";
  const noSupervisors = role === "worker" && supervisors.data?.length === 0;

  function change(update: () => void) {
    update();
    invite.reset();
    setCopied(false);
  }

  async function copy() {
    await navigator.clipboard.writeText(link);
    setCopied(true);
  }

  return (
    <Card title="Invite people">
      <p className="text-sm text-muted-foreground">
        Send the link on WhatsApp or email. Whoever opens it joins {team.name}. It works for 7 days.
      </p>
      <form
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          setCopied(false);
          invite.mutate();
        }}
      >
        {teams.length > 1 && (
          <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm">
            Team
            <select
              className={inputClass}
              value={team.id}
              onChange={(e) =>
                change(() => {
                  setTeamId(Number(e.target.value));
                  setSupervisorId("");
                })
              }
            >
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm">
          They will be a
          <select
            className={inputClass}
            value={role}
            onChange={(e) => change(() => setRole(e.target.value as typeof role))}
          >
            {canInviteManagers && <option value="manager">Manager, who assigns the work</option>}
            <option value="supervisor">Supervisor, who checks the work</option>
            <option value="worker">Worker, who does the work</option>
          </select>
        </label>
        {role === "worker" && !noSupervisors && (
          <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm">
            Who reviews their work
            <select
              className={inputClass}
              required
              value={supervisorId}
              onChange={(e) => change(() => setSupervisorId(e.target.value))}
            >
              <option value="">Choose a supervisor</option>
              {supervisors.data?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name}
                </option>
              ))}
            </select>
          </label>
        )}
        <Button type="submit" size="lg" className="h-10 px-4" disabled={invite.isPending || noSupervisors}>
          {invite.isPending ? "Making the link…" : "Get invite link"}
        </Button>
      </form>
      {noSupervisors && (
        <p className="text-sm text-status-review">Invite a supervisor first. Every worker needs one to review their work.</p>
      )}
      {invite.isError && (
        <p role="alert" className="text-sm text-destructive">
          {Object.values(apiErrors(invite.error))[0]}
        </p>
      )}
      {link && (
        <div className="flex gap-2">
          <input className={inputClass} readOnly aria-label="Invite link" value={link} onFocus={(e) => e.target.select()} />
          <Button variant="outline" size="lg" className="h-10 px-4" onClick={copy}>
            {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}
          </Button>
        </div>
      )}
    </Card>
  );
}
