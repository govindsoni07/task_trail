import { ChevronLeft, CircleCheck, Plus, Send, Trash2 } from "lucide-react";
import { useState } from "react";

import { inputClass } from "@/components/tasks/TaskBits";
import { Button } from "@/components/ui/button";
import { formatGps, formatStampTime } from "@/lib/camera";
import { MAX_PHOTOS, type ProofPhoto } from "@/lib/proofs";
import { cn } from "@/lib/utils";

type ReviewProofProps = {
  photos: ProofPhoto[];
  remarks: string;
  checklistTotal: number;
  sending: boolean;
  error: string;
  onRemarks: (remarks: string) => void;
  onAdd: () => void;
  onRemove: (photo: ProofPhoto) => void;
  onSubmit: () => void;
  onBack: () => void;
};

/** The photos the worker is about to send, with remarks. */
export function ReviewProof(props: ReviewProofProps) {
  const { photos, remarks, checklistTotal, sending, error, onRemarks, onAdd, onRemove, onSubmit, onBack } = props;
  const [selected, setSelected] = useState(photos.length - 1); // the photo just taken
  const index = Math.min(selected, photos.length - 1);
  const photo = photos[index];

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col gap-4 p-4">
      <header className="grid grid-cols-[2.75rem_1fr_2.75rem] items-center">
        <Button variant="outline" size="icon" className="size-11 rounded-full" aria-label="Back to the task" onClick={onBack}>
          <ChevronLeft className="size-5" />
        </Button>
        <h1 className="text-center text-lg font-semibold">Review proof</h1>
      </header>

      <div className="relative overflow-hidden rounded-2xl border bg-black">
        <img
          src={photo.url}
          alt={`Photo ${index + 1}, taken ${formatStampTime(photo.capturedAt)} at ${formatGps(photo)}`}
          className="max-h-[55dvh] w-full object-contain"
        />
        <button
          type="button"
          aria-label={`Remove photo ${index + 1}`}
          disabled={sending}
          onClick={() => onRemove(photo)}
          className="absolute top-3 right-3 grid size-10 place-items-center rounded-full bg-black/60 text-white outline-none hover:bg-black/80 focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Trash2 className="size-4" />
        </button>
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm text-muted-foreground">
          Photos ({photos.length} of {MAX_PHOTOS})
        </h2>
        <div className="grid grid-cols-5 gap-2">
          {photos.map((p, i) => (
            <button
              key={p.url}
              type="button"
              aria-label={`Show photo ${i + 1}`}
              aria-pressed={i === index}
              onClick={() => setSelected(i)}
              className={cn(
                "aspect-square overflow-hidden rounded-xl border-2 outline-none focus-visible:ring-2 focus-visible:ring-ring",
                i === index && "border-primary",
              )}
            >
              <img src={p.url} alt="" className="size-full object-cover" />
            </button>
          ))}
          {photos.length < MAX_PHOTOS && (
            <button
              type="button"
              aria-label="Take another photo"
              disabled={sending}
              onClick={onAdd}
              className="grid aspect-square place-items-center rounded-xl border-2 border-dashed text-muted-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Plus className="size-5" />
            </button>
          )}
        </div>
      </section>

      <label className="flex flex-col gap-2 text-sm text-muted-foreground">
        Remarks (optional)
        <textarea
          className={cn(inputClass, "h-auto min-h-24 py-2 text-foreground")}
          maxLength={2000}
          value={remarks}
          disabled={sending}
          onChange={(e) => onRemarks(e.target.value)}
        />
      </label>

      {checklistTotal > 0 && (
        <p className="flex items-center gap-2 rounded-xl bg-status-approved/15 p-3 text-sm">
          <CircleCheck className="size-4 text-status-approved" />
          Checklist complete ({checklistTotal} of {checklistTotal})
        </p>
      )}

      <div className="mt-auto flex flex-col gap-3 pt-2">
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button size="lg" className="h-12 text-base" disabled={sending} onClick={onSubmit}>
          <Send /> {sending ? "Sending…" : "Submit for review"}
        </Button>
      </div>
    </div>
  );
}
