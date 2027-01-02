import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiErrors, listWorkers, reassignTask, type Task } from "@/lib/tasks";
import { inputClass } from "./TaskBits";

/** Lets a manager or admin give a task to another worker of its team, until the work is handed in. */
export function ReassignTask({ task }: { task: Task }) {
  const queryClient = useQueryClient();
  const workers = useQuery({ queryKey: ["users", "workers"], queryFn: listWorkers });
  const give = useMutation({
    mutationFn: (worker: number) => reassignTask(task.id, worker),
    onSuccess: () => queryClient.invalidateQueries({ predicate: ({ queryKey }) => queryKey[0] !== "me" }),
  });
  const team = workers.data?.filter((w) => w.team?.id === task.team.id) ?? [];
  const current = task.assigned_to;

  return (
    <div className="flex flex-col gap-1.5">
      <select
        aria-label="Assigned to"
        className={inputClass}
        value={give.isPending ? give.variables : (current?.id ?? "")}
        disabled={give.isPending || !workers.data}
        onChange={(e) => give.mutate(Number(e.target.value))}
      >
        {!current && <option value="">Nobody yet</option>}
        {current && !team.some((w) => w.id === current.id) && <option value={current.id}>{current.full_name}</option>}
        {team.map((w) => (
          <option key={w.id} value={w.id}>
            {w.full_name}
          </option>
        ))}
      </select>
      {give.isError && (
        <p role="alert" className="text-sm text-destructive">
          {Object.values(apiErrors(give.error))[0]}
        </p>
      )}
    </div>
  );
}
