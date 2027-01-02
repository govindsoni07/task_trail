import { X } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";

/** A window over the page. Escape, the X and a click outside all close it. */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);

  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onClose={onClose}
      onPointerDown={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-2xl border bg-card text-foreground shadow-2xl backdrop:bg-black/60"
    >
      <div className="flex flex-col gap-5 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="truncate text-lg font-semibold">{title}</h2>
          <Button variant="ghost" size="icon" aria-label="Close" onClick={() => dialog.current?.close()}>
            <X />
          </Button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
