import type { InputHTMLAttributes } from "react";

type Props = InputHTMLAttributes<HTMLInputElement> & { label: string };

export function TextField({ label, id, ...input }: Props) {
  return (
    <label htmlFor={id} className="flex flex-col gap-1 text-sm font-medium">
      {label}
      <input
        id={id}
        className="h-9 rounded-lg border px-3 text-sm font-normal outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        {...input}
      />
    </label>
  );
}
