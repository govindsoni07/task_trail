import { Eye, EyeOff } from "lucide-react";
import { type InputHTMLAttributes, useState } from "react";

type Props = InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string };

/** A labelled input for the login pages. Passwords get a button that shows what was typed. */
export function TextField({ label, hint, id, type, ...input }: Props) {
  const [shown, setShown] = useState(false);
  const isPassword = type === "password";

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={isPassword && shown ? "text" : type}
          aria-describedby={hint && `${id}-hint`}
          className={`h-12 w-full rounded-xl border border-input bg-card px-4 text-base transition-shadow outline-none focus-visible:border-ring focus-visible:ring-4 focus-visible:ring-ring/25 ${isPassword ? "pr-12" : ""}`}
          {...input}
        />
        {isPassword && (
          <button
            type="button"
            aria-label={shown ? "Hide password" : "Show password"}
            aria-pressed={shown}
            onClick={() => setShown(!shown)}
            className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-xl text-muted-foreground outline-none hover:text-foreground focus-visible:text-link"
          >
            {shown ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
          </button>
        )}
      </div>
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}
