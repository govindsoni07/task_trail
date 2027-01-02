import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { Camera, Check, ChevronLeft, CircleCheck, Images, Lock, Send } from "lucide-react";
import { Link, useParams } from "react-router-dom";

import { useAuth } from "@/auth/AuthContext";
import { AppShell } from "@/components/AppShell";
import { LastRejection } from "@/components/proof/LastRejection";
import { ReassignTask } from "@/components/tasks/ReassignTask";
import { Card, Deadline, Notice, PriorityTag, StatusBadge } from "@/components/tasks/TaskBits";
import { buttonVariants } from "@/components/ui/button";
import { apiErrors, canReview, canWorkOn, type ChecklistItem, getTask, hasProof, type Task, tickItem, waitingOn } from "@/lib/tasks";
import { cn } from "@/lib/utils";

export default function TaskDetailPage() {
  const { me } = useAuth();
  const { id = "" } = useParams();
  const { data: task, isPending, error, refetch } = useQuery({
    queryKey: ["tasks", "detail", id],
    queryFn: () => getTask(id),
  });
  const notFound = isAxiosError(error) && error.response?.status === 404;

  return (
    <AppShell title="Task details">
      <Link
        to={me?.role === "worker" ? "/worker" : "/tasks"}
        className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="size-4" /> Back to tasks
      </Link>
      {task ? (
        <TaskDetail task={task} />
      ) : isPending ? (
        <Notice>Loading the task…</Notice>
      ) : notFound ? (
        <Notice>This task doesn't exist, or you don't have access to it.</Notice>
      ) : (
        <Notice onRetry={() => refetch()}>Couldn't load the task.</Notice>
      )}
    </AppShell>
  );
}

function TaskDetail({ task }: { task: Task }) {
  const { me } = useAuth();
  const waiting = waitingOn(task);
  const isMine = me?.id === task.assigned_to?.id;
  const canTick = isMine && canWorkOn(task.status);
  const canReassign =
    (me?.role === "manager" || me?.role === "admin") &&
    (canWorkOn(task.status) || task.status === "locked" || task.status === "escalated");
  const details: [string, string][] = [
    ...(canReassign ? [] : [["Assigned to", task.assigned_to?.full_name ?? "Unassigned"] as [string, string]]),
    ["Supervisor", task.reviewer?.full_name ?? "None"],
    ["Created by", task.created_by?.full_name ?? "Unknown"],
    ["Team", task.team.name],
    ["Attempts allowed", String(task.max_attempts)],
  ];

  return (
    <>
      <div className="flex flex-col gap-2">
        <h2 className="text-2xl font-semibold wrap-anywhere">{task.title}</h2>
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge status={task.status} />
          <PriorityTag priority={task.priority} />
        </div>
      </div>

      {task.status === "locked" && (
        <p className="flex items-start gap-3 rounded-xl bg-status-locked/15 p-4 text-sm wrap-anywhere">
          <Lock className="mt-0.5 size-4 shrink-0" />
          This task is locked. It opens when {waiting.map((t) => t.title).join(", ") || "its earlier tasks"}{" "}
          {waiting.length > 1 ? "are" : "is"} approved.
        </p>
      )}

      {isMine && task.status === "submitted" && (
        <p className="flex items-start gap-3 rounded-xl bg-status-review/15 p-4 text-sm">
          <Send className="mt-0.5 size-4 shrink-0" />
          Your proof was sent. {task.reviewer?.full_name ?? "Your manager"} will review it.
        </p>
      )}

      {isMine && (task.status === "supervisor_approved" || task.status === "approved") && (
        <p className="flex items-start gap-3 rounded-xl bg-status-approved/15 p-4 text-sm">
          <CircleCheck className="mt-0.5 size-4 shrink-0 text-status-approved" />
          {task.status === "approved"
            ? "Your work was approved. This task is done."
            : "Your supervisor approved this. Your manager gives the final approval."}
        </p>
      )}

      {isMine && task.attempt_no && (canWorkOn(task.status) || task.status === "escalated") && <LastRejection task={task} />}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-5">
          {task.description && (
            <Card title="Description">
              <p className="text-sm wrap-anywhere whitespace-pre-line text-muted-foreground">{task.description}</p>
            </Card>
          )}
          <Checklist task={task} canTick={canTick} />
          {canTick && <CaptureLink task={task} />}
          {me && me.role !== "worker" && hasProof(task.status) && (
            <Link to={`/tasks/${task.id}/review`} className={cn(buttonVariants({ size: "lg" }), "h-12 text-base")}>
              <Images /> {canReview(task, me) ? "Review proof" : "View proof"}
            </Link>
          )}
        </div>
        <div className="flex flex-col gap-5">
          <Card title="Details">
            {canReassign && (
              <div className="flex flex-col gap-1.5 text-sm">
                <span className="text-muted-foreground">Assigned to</span>
                <ReassignTask task={task} />
              </div>
            )}
            <dl className="flex flex-col gap-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Deadline</dt>
                <dd className="text-right">
                  <Deadline task={task} />
                </dd>
              </div>
              {details.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="text-right">{value}</dd>
                </div>
              ))}
            </dl>
          </Card>
          <Card title="Depends on">
            {task.prerequisites.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing. This task can start any time.</p>
            ) : (
              <ul className="flex flex-col gap-2 text-sm">
                {task.prerequisites.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 rounded-lg bg-muted px-3 py-2 wrap-anywhere">
                    {/* A worker may not have access to someone else's task, so it isn't a link for them. */}
                    {me?.role === "worker" ? (
                      p.title
                    ) : (
                      <Link to={`/tasks/${p.id}`} className="hover:underline">
                        {p.title}
                      </Link>
                    )}
                    <StatusBadge status={p.status} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

function CaptureLink({ task }: { task: Task }) {
  if (task.checklist_done < task.checklist_total) {
    return <p className="text-center text-sm text-muted-foreground">Finish the checklist to capture proof.</p>;
  }
  return (
    <Link to={`/tasks/${task.id}/proof`} className={cn(buttonVariants({ size: "lg" }), "h-12 text-base")}>
      <Camera /> {task.attempt_no ? `Retake proof (attempt ${task.attempt_no + 1} of ${task.max_attempts})` : "Capture proof"}
    </Link>
  );
}

function Checklist({ task, canTick }: { task: Task; canTick: boolean }) {
  const queryClient = useQueryClient();
  const tick = useMutation({
    mutationFn: (item: ChecklistItem) => tickItem(task.id, item.id, !item.is_done),
    // The first tick also moves the task to "In progress", so reload everything about tasks.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["tasks"] }),
  });

  return (
    <Card
      title="Checklist"
      aside={
        <span className="text-xs text-muted-foreground">
          {task.checklist_done} of {task.checklist_total} done
        </span>
      }
    >
      {task.checklist.length === 0 && <p className="text-sm text-muted-foreground">No checklist for this task.</p>}
      <div className="flex flex-col gap-2">
        {task.checklist.map((item) => {
          const saving = tick.isPending && tick.variables.id === item.id;
          const checked = saving ? !item.is_done : item.is_done;
          return (
            <label
              key={item.id}
              className={cn(
                "flex min-h-12 items-center gap-3 rounded-xl border px-4 py-3 text-sm has-focus-visible:border-ring",
                canTick && "cursor-pointer hover:bg-accent/50",
              )}
            >
              <input
                type="checkbox"
                className="peer sr-only"
                checked={checked}
                disabled={!canTick || tick.isPending}
                onChange={() => tick.mutate(item)}
              />
              <span
                className={cn(
                  "grid size-5 shrink-0 place-items-center rounded-md border border-input",
                  checked && "border-primary bg-primary text-primary-foreground",
                )}
              >
                {checked && <Check className="size-3.5" />}
              </span>
              <span className={cn("flex-1 wrap-anywhere", checked && "text-muted-foreground")}>{item.text}</span>
              {item.done_by && <span className="text-xs text-muted-foreground">{item.done_by.full_name}</span>}
            </label>
          );
        })}
      </div>
      {tick.isError && (
        <p role="alert" className="text-sm text-destructive">
          {apiErrors(tick.error).form ?? "Couldn't save that tick."}
        </p>
      )}
    </Card>
  );
}
