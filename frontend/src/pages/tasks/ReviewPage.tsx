import { useQuery } from "@tanstack/react-query";
import { Check, ChevronLeft, Minus } from "lucide-react";
import { Link, useParams } from "react-router-dom";

import { useAuth } from "@/auth/AuthContext";
import { AppShell } from "@/components/AppShell";
import { Avatar } from "@/components/Avatar";
import { ProofPhotos } from "@/components/proof/ProofPhotos";
import { ReviewActions } from "@/components/proof/ReviewActions";
import { ReviewResult } from "@/components/proof/ReviewResult";
import { Card, Notice, PriorityTag, StatusBadge } from "@/components/tasks/TaskBits";
import { formatStampTime } from "@/lib/camera";
import { listSubmissions, type Submission } from "@/lib/proofs";
import { canReview, getTask, type Task } from "@/lib/tasks";

/** The proof of a task's latest attempt, for the people who review it. */
export default function ReviewPage() {
  const { id = "" } = useParams();
  const task = useQuery({ queryKey: ["tasks", "detail", id], queryFn: () => getTask(id) });
  const submissions = useQuery({
    // The task changes when a new attempt comes in, so an old attempt is never shown as the latest.
    queryKey: ["tasks", "submissions", id, task.data?.updated_at],
    queryFn: () => listSubmissions(id),
    enabled: task.isSuccess,
    staleTime: 30 * 60_000, // every load makes new photo links, so don't reload the photos on each click
  });
  const latest = submissions.data?.at(-1);

  function reload() {
    if (task.isError) task.refetch();
    else submissions.refetch();
  }

  return (
    <AppShell
      title="Review submission"
      subtitle={latest && `Attempt ${latest.attempt_no} · submitted ${formatStampTime(new Date(latest.submitted_at))}`}
    >
      <Link
        to={`/tasks/${id}`}
        className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="size-4" /> Back to the task
      </Link>
      {task.data && latest ? (
        <Review task={task.data} submission={latest} onReload={reload} />
      ) : task.isError || submissions.isError ? (
        <Notice onRetry={reload}>Couldn't load the proof.</Notice>
      ) : submissions.isPending ? (
        <Notice>Loading the proof…</Notice>
      ) : (
        <Notice>No proof has been sent for this task yet.</Notice>
      )}
    </AppShell>
  );
}

type ReviewProps = { task: Task; submission: Submission; onReload: () => void };

function Review({ task, submission, onReload }: ReviewProps) {
  const { me } = useAuth();
  const worker = submission.submitted_by?.full_name ?? "Unknown worker";
  const details: [string, string][] = [
    ["Submitted", formatStampTime(new Date(submission.submitted_at))],
    ["Device", submission.photos[0].device_info],
    ["Attempt", `${submission.attempt_no} of ${task.max_attempts}`],
  ];

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-2xl font-semibold wrap-anywhere">{task.title}</h2>
        <StatusBadge status={task.status} />
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
        <ProofPhotos key={submission.id} photos={submission.photos} onReload={onReload} />
        <div className="flex flex-col gap-5">
          <Card title="Submission" aside={<PriorityTag priority={task.priority} />}>
            <div className="flex items-center gap-3">
              <Avatar name={worker} />
              <div className="text-sm">
                <p className="font-medium">{worker}</p>
                <p className="text-xs text-muted-foreground">Worker · {task.team.name}</p>
              </div>
            </div>
            <dl className="flex flex-col gap-3 text-sm">
              {details.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="text-right">{value}</dd>
                </div>
              ))}
            </dl>
          </Card>
          <Card title="Checklist and remarks">
            {task.checklist.length > 0 && (
              <ul className="flex flex-col gap-3 text-sm">
                {task.checklist.map((item) => (
                  <li key={item.id} className="flex items-start gap-3 wrap-anywhere">
                    {item.is_done ? (
                      <Check aria-label="Done" className="mt-0.5 size-4 shrink-0 text-status-approved" />
                    ) : (
                      <Minus aria-label="Not done" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    )}
                    {item.text}
                  </li>
                ))}
              </ul>
            )}
            <div className="rounded-xl bg-muted p-4 text-sm">
              <p className="mb-1 text-xs font-medium tracking-wider text-muted-foreground uppercase">Worker remarks</p>
              <p className="wrap-anywhere whitespace-pre-line">{submission.remarks || "None"}</p>
            </div>
          </Card>
          {submission.reviews.map((review) => (
            <ReviewResult key={review.id} review={review} />
          ))}
          {me && canReview(task, me) && <ReviewActions task={task} submission={submission} />}
        </div>
      </div>
    </>
  );
}
