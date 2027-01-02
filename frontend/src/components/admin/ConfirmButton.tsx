import { useState } from "react";

import { Button } from "@/components/ui/button";

/** Asks once more in place before doing something that can't be undone. */
export function ConfirmButton(props: { label: string; question: string; yes: string; busy: boolean; onConfirm: () => void }) {
  const { label, question, yes, busy, onConfirm } = props;
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Button variant="destructive" size="lg" className="w-fit px-3" onClick={() => setAsking(true)}>
        {label}
      </Button>
    );
  }
  return (
    <div className="flex flex-col gap-3 rounded-xl bg-status-rejected/15 p-4 text-sm">
      <p>{question}</p>
      <div className="flex gap-2">
        <Button variant="destructive" size="lg" className="px-3" disabled={busy} onClick={onConfirm}>
          {busy ? "Working…" : yes}
        </Button>
        <Button variant="ghost" size="lg" className="px-3" onClick={() => setAsking(false)}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
