import { initials } from "@/lib/format";

export function Avatar({ name }: { name: string }) {
  return (
    <span
      aria-hidden
      className="grid size-8 shrink-0 place-items-center rounded-full border border-primary/40 bg-primary/15 text-xs font-medium text-link"
    >
      {initials(name)}
    </span>
  );
}
