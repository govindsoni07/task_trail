import { Dialog } from "@base-ui/react/dialog";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Send, X } from "lucide-react";
import { useState } from "react";

import { inputClass } from "@/components/tasks/TaskBits";
import { Button } from "@/components/ui/button";
import { type Decision, MAX_REASON, reviewSubmission, type Submission } from "@/lib/proofs";
import { apiErrors, type Task } from "@/lib/tasks";
import { cn } from "@/lib/utils";

const REASONS = [
  { label: "Blurry photo", text: "The photo is blurry. Please take it again." },
  { label: "Wrong location", text: "The photo was taken at the wrong location." },
  { label: "Task not complete", text: "The work isn't complete yet." },
  { label: "Other", text: "" },
];

const rejectButton = "bg-status-rejected text-white hover:bg-status-rejected/85 dark:text-black";

/** Approve and reject, for the person whose turn it is to review. */
export function ReviewActions({ task, submission }: { task: Task; submission: Submission }) {
  const queryClient = useQueryClient();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");

  const review = useMutation({
    mutationFn: (decision: Decision) =>
      reviewSubmission(submission.id, decision, decision === "rejected" ? reason.trim() : ""),
    networkMode: "always", // fail right away when offline, instead of waiting silently
    onSuccess: () => {
      setRejecting(false);
      return queryClient.invalidateQueries({ queryKey: ["tasks"] });
    },
  });
  const error = review.isError && (
    <p role="alert" className="text-sm text-destructive">
      {Object.values(apiErrors(review.error))[0]}
    </p>
  );

  function changeRejecting(open: boolean) {
    if (review.isPending) return;
    review.reset();
    setRejecting(open);
  }

  const isFinal = task.status === "supervisor_approved";
  const worker = submission.submitted_by?.full_name ?? "The worker";
  const attemptsLeft = submission.attempt_no < task.max_attempts;

  return (
    <div className="flex flex-col gap-3">
      {!rejecting && error}
      <div className="grid grid-cols-2 gap-3">
        <Dialog.Root open={rejecting} onOpenChange={changeRejecting}>
          <Dialog.Trigger
            render={<Button size="lg" className={cn("h-12 text-base", rejectButton)} disabled={review.isPending} />}
          >
            <X /> Reject
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Backdrop className="fixed inset-0 z-20 bg-black/60" />
            <Dialog.Popup className="fixed top-1/2 left-1/2 z-20 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-1/2 flex-col gap-4 overflow-y-auto rounded-2xl border bg-popover p-6 text-popover-foreground outline-none">
              <div>
                <Dialog.Title className="text-xl font-semibold">Reject this submission?</Dialog.Title>
                <Dialog.Description className="mt-1 text-sm text-muted-foreground">
                  {attemptsLeft
                    ? `${worker} sees your reason and can send new photos (attempt ${submission.attempt_no + 1} of ${task.max_attempts}).`
                    : `This was the last of ${task.max_attempts} attempts, so the task will be escalated.`}
                </Dialog.Description>
              </div>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Common reasons">
                {REASONS.map(({ label, text }) => (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={text !== "" && reason === text}
                    onClick={() => setReason(text)}
                    className={cn(
                      "h-9 rounded-full border px-4 text-sm",
                      text !== "" && reason === text && "border-primary bg-primary/15 font-medium text-link",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <label className="flex flex-col gap-2 text-sm">
                Reason for the worker (required)
                <textarea
                  className={cn(inputClass, "h-auto min-h-24 py-2")}
                  maxLength={MAX_REASON}
                  value={reason}
                  disabled={review.isPending}
                  onChange={(e) => setReason(e.target.value)}
                />
                <span className="self-end text-xs text-muted-foreground tabular-nums">
                  {reason.length} / {MAX_REASON}
                </span>
              </label>
              {error}
              <div className="flex justify-end gap-3">
                <Dialog.Close render={<Button variant="outline" size="lg" className="h-11 px-5" />}>Cancel</Dialog.Close>
                <Button
                  size="lg"
                  className={cn("h-11 px-5", rejectButton)}
                  disabled={!reason.trim() || review.isPending}
                  onClick={() => review.mutate("rejected")}
                >
                  <Send /> {review.isPending ? "Sending…" : "Reject and send back"}
                </Button>
              </div>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
        <Button size="lg" className="h-12 text-base" disabled={review.isPending} onClick={() => review.mutate("approved")}>
          <Check /> {review.isPending && !rejecting ? "Saving…" : isFinal ? "Final approve" : "Approve"}
        </Button>
      </div>
    </div>
  );
}
