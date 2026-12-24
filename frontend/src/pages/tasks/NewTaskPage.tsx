import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, Plus, X } from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { AppShell } from "@/components/AppShell";
import { Card, inputClass, StatusBadge } from "@/components/tasks/TaskBits";
import { Button, buttonVariants } from "@/components/ui/button";
import { toLocalInput } from "@/lib/format";
import { apiErrors, createTask, listTasks, listWorkers, type Priority, type TaskLink } from "@/lib/tasks";
import { cn } from "@/lib/utils";

const PRIORITIES: [Priority, string][] = [
  ["low", "Low"],
  ["medium", "Medium"],
  ["high", "High"],
  ["urgent", "Urgent"],
];

export default function NewTaskPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const workers = useQuery({ queryKey: ["users", "workers"], queryFn: listWorkers });

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [workerId, setWorkerId] = useState("");
  const [priority, setPriority] = useState<Priority>("medium");
  const [deadline, setDeadline] = useState("");
  const [earliest] = useState(() => toLocalInput(new Date()));
  const [steps, setSteps] = useState([{ key: 0, text: "" }]);
  const [nextKey, setNextKey] = useState(1);
  const [dependsOn, setDependsOn] = useState<TaskLink[]>([]);

  const create = useMutation({
    mutationFn: createTask,
    onSuccess: (task) => {
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      navigate(`/tasks/${task.id}`, { replace: true });
    },
  });
  const errors: Record<string, string> = create.isError ? apiErrors(create.error) : {};
  const worker = workers.data?.find((w) => String(w.id) === workerId);

  function addStep() {
    setSteps([...steps, { key: nextKey, text: "" }]);
    setNextKey(nextKey + 1);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    create.mutate({
      title: title.trim(),
      description: description.trim(),
      priority,
      deadline: deadline ? new Date(deadline).toISOString() : null,
      assigned_to: Number(workerId),
      checklist: steps.filter((s) => s.text.trim()).map((s) => ({ text: s.text.trim() })),
      depends_on: dependsOn.map((t) => t.id),
    });
  }

  return (
    <AppShell title="New task" subtitle="Define the work and who does it">
      <Link to="/tasks" className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" /> Back to tasks
      </Link>
      <form onSubmit={handleSubmit} className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-5">
          <Card title="Task details">
            <Field label="Task title" error={errors.title}>
              <input
                className={inputClass}
                required
                maxLength={200}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </Field>
            <Field label="Description" error={errors.description}>
              <textarea
                className={cn(inputClass, "h-auto min-h-24 py-2")}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Assign to"
                error={errors.assigned_to ?? (workers.isError ? "Couldn't load the workers." : undefined)}
              >
                <select
                  className={inputClass}
                  required
                  value={workerId}
                  onChange={(e) => {
                    setWorkerId(e.target.value);
                    setDependsOn([]); // tasks can only depend on tasks in the worker's team
                  }}
                >
                  <option value="">{workers.isPending ? "Loading workers…" : "Pick a worker"}</option>
                  {workers.data?.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.full_name}
                      {w.team && ` · ${w.team.name}`}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Deadline" error={errors.deadline}>
                <input
                  type="datetime-local"
                  min={earliest}
                  className={inputClass}
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                />
              </Field>
            </div>
            <fieldset className="flex flex-col gap-1.5">
              <legend className="mb-1.5 text-sm font-medium">Priority</legend>
              <div className="flex w-fit rounded-lg border bg-muted p-1">
                {PRIORITIES.map(([value, label]) => (
                  <label
                    key={value}
                    className="cursor-pointer rounded-md px-3 py-1.5 text-sm text-muted-foreground has-checked:bg-primary/20 has-checked:font-medium has-checked:text-link has-focus-visible:ring-2 has-focus-visible:ring-ring"
                  >
                    <input
                      type="radio"
                      name="priority"
                      className="sr-only"
                      checked={priority === value}
                      onChange={() => setPriority(value)}
                    />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
          </Card>

          <Card title="Checklist">
            <p className="text-sm text-muted-foreground">The worker ticks each step. Empty steps are skipped.</p>
            {steps.map((step, i) => (
              <div key={step.key} className="flex items-center gap-2">
                <span className="w-5 text-sm text-muted-foreground tabular-nums">{i + 1}</span>
                <input
                  aria-label={`Step ${i + 1}`}
                  className={inputClass}
                  maxLength={300}
                  value={step.text}
                  onChange={(e) =>
                    setSteps(steps.map((s) => (s.key === step.key ? { ...s, text: e.target.value } : s)))
                  }
                />
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove step ${i + 1}`}
                  onClick={() => setSteps(steps.filter((s) => s.key !== step.key))}
                >
                  <X />
                </Button>
              </div>
            ))}
            {errors.checklist && <ErrorText>{errors.checklist}</ErrorText>}
            <Button variant="outline" className="h-10 border-dashed" onClick={addStep}>
              <Plus /> Add step
            </Button>
          </Card>
        </div>

        <div className="flex flex-col gap-5">
          <Card title="Dependencies">
            <p className="text-sm text-muted-foreground">This task stays locked until every task below is approved.</p>
            {worker?.team ? (
              <DependencyPicker
                key={worker.team.id}
                teamId={worker.team.id}
                chosen={dependsOn}
                onChange={setDependsOn}
              />
            ) : (
              <p className="text-sm text-muted-foreground">Pick a worker first.</p>
            )}
            {errors.depends_on && <ErrorText>{errors.depends_on}</ErrorText>}
          </Card>
          {errors.form && <ErrorText>{errors.form}</ErrorText>}
          <div className="flex justify-end gap-2">
            <Link to="/tasks" className={cn(buttonVariants({ variant: "ghost", size: "lg" }), "h-10 px-4")}>
              Cancel
            </Link>
            <Button type="submit" size="lg" className="h-10 px-5" disabled={create.isPending}>
              {create.isPending ? "Creating…" : "Create task"}
            </Button>
          </div>
        </div>
      </form>
    </AppShell>
  );
}

function ErrorText({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="text-sm text-destructive">
      {children}
    </p>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-medium">
      {label}
      {children}
      {error && <ErrorText>{error}</ErrorText>}
    </label>
  );
}

type DependencyPickerProps = { teamId: number; chosen: TaskLink[]; onChange: (tasks: TaskLink[]) => void };

function DependencyPicker({ teamId, chosen, onChange }: DependencyPickerProps) {
  const [search, setSearch] = useState("");
  const term = search.trim();
  const query = { search: term, page_size: 20 };
  const { data, isPending, isError } = useQuery({
    queryKey: ["tasks", query],
    queryFn: () => listTasks(query),
    enabled: term.length > 1,
  });
  const matches =
    data?.results.filter((t) => t.team.id === teamId && !chosen.some((c) => c.id === t.id)).slice(0, 6) ?? [];

  return (
    <>
      <input
        type="search"
        aria-label="Search for a task this one depends on"
        placeholder="Search tasks"
        className={inputClass}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} // don't submit the form
      />
      {term.length > 1 && (
        <ul className="flex flex-col gap-1 text-sm">
          {matches.map((task) => (
            <li key={task.id}>
              <button
                type="button"
                className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left wrap-anywhere hover:bg-accent"
                onClick={() => {
                  onChange([...chosen, { id: task.id, title: task.title, status: task.status }]);
                  setSearch("");
                }}
              >
                {task.title}
                <StatusBadge status={task.status} />
              </button>
            </li>
          ))}
          {matches.length === 0 && (
            <li className="px-3 py-2 text-muted-foreground">
              {isPending ? "Searching…" : isError ? "Couldn't search the tasks." : "No matching tasks in this team."}
            </li>
          )}
        </ul>
      )}
      {chosen.map((task) => (
        <div key={task.id} className="flex items-center gap-2 rounded-lg bg-muted py-1 pr-1 pl-3 text-sm">
          <span className="min-w-0 flex-1 truncate">{task.title}</span>
          <StatusBadge status={task.status} />
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Remove ${task.title}`}
            onClick={() => onChange(chosen.filter((t) => t.id !== task.id))}
          >
            <X />
          </Button>
        </div>
      ))}
    </>
  );
}
