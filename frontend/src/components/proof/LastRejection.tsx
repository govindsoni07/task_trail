import { useQuery } from "@tanstack/react-query";

import { ReviewResult } from "@/components/proof/ReviewResult";
import { Notice } from "@/components/tasks/TaskBits";
import { formatStampTime } from "@/lib/camera";
import { listSubmissions } from "@/lib/proofs";
import type { Task } from "@/lib/tasks";

/** Shows the worker why their latest attempt was rejected, next to the photos they sent. */
export function LastRejection({ task }: { task: Task }) {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["tasks", "submissions", String(task.id), task.updated_at],
    queryFn: () => listSubmissions(String(task.id)),
    staleTime: 30 * 60_000, // every load makes new photo links, so don't reload the photos on each click
  });
  if (isPending) return <Notice>Loading the reason…</Notice>;
  if (isError) return <Notice onRetry={() => refetch()}>Couldn't load why this was rejected.</Notice>;

  const latest = data.at(-1);
  const rejection = latest?.reviews.find((review) => review.decision === "rejected");
  if (!latest || !rejection) return null;

  return (
    <section aria-label="Why it was rejected" className="flex flex-col gap-3 rounded-2xl border border-status-rejected p-4">
      <ReviewResult review={rejection} />
      <p className="text-sm text-muted-foreground">
        Your attempt {latest.attempt_no} of {task.max_attempts}
        {task.status === "escalated" && ". No attempts are left, so your manager decides what happens next."}
      </p>
      <div className="flex flex-wrap gap-2">
        {latest.photos.map(
          (photo, i) =>
            photo.url && (
              <a
                key={photo.id}
                href={photo.url}
                target="_blank"
                rel="noreferrer"
                className="overflow-hidden rounded-xl border outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <img
                  src={photo.url}
                  alt={`Photo ${i + 1}, taken ${formatStampTime(new Date(photo.captured_at))}. Open full size`}
                  className="size-20 object-cover"
                />
              </a>
            ),
        )}
      </div>
    </section>
  );
}
