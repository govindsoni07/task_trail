import { CircleCheck, CircleX } from "lucide-react";

import { formatStampTime } from "@/lib/camera";
import type { Review } from "@/lib/proofs";
import { cn } from "@/lib/utils";

/** One decision that was already made: who, when, and the reason if it was rejected. */
export function ReviewResult({ review }: { review: Review }) {
  const approved = review.decision === "approved";
  const Icon = approved ? CircleCheck : CircleX;
  const stage = review.stage === "manager" ? "Manager" : "Supervisor";
  return (
    <div className={cn("flex items-start gap-3 rounded-xl p-4 text-sm", approved ? "bg-status-approved/15" : "bg-status-rejected/15")}>
      <Icon className={cn("mt-0.5 size-4 shrink-0", approved ? "text-status-approved" : "text-status-rejected")} />
      <div className="min-w-0">
        <p className="font-medium">
          {stage} {approved ? "approved" : "rejected"} this
        </p>
        {review.reason && <p className="mt-1 wrap-anywhere whitespace-pre-line">{review.reason}</p>}
        <p className="mt-1 text-xs text-muted-foreground">
          {review.reviewer?.full_name ?? stage} · {formatStampTime(new Date(review.created_at))}
        </p>
      </div>
    </div>
  );
}
