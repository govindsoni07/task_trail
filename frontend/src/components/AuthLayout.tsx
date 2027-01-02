import { ShieldCheck } from "lucide-react";
import { lazy, type ReactNode, Suspense, useEffect, useRef } from "react";
import { Link } from "react-router-dom";

import { FitText } from "@/landing/FitText";

const AuthScene = lazy(() => import("@/landing/AuthScene"));

type Props = {
  title: string;
  intro?: ReactNode;
  /** The big words beside the form, one per line. */
  words: string[];
  /** One true or false for each field: is it filled in? Every filled field turns one of the 3D objects real. */
  done?: boolean[];
  children: ReactNode;
};

/** The frame for logging in, registering and resetting a password. */
export function AuthLayout({ title, intro, words, done = [false, false], children }: Props) {
  const pointer = useRef({ x: -9999, y: -9999 });
  useEffect(() => {
    const move = (e: PointerEvent) => (pointer.current = { x: e.clientX, y: e.clientY });
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, []);

  return (
    <div className="flex min-h-dvh flex-col lg:grid lg:grid-cols-[1.15fr_1fr]">
      <aside className="relative flex h-[32svh] min-h-52 flex-col overflow-clip bg-[#3a36ff] pt-16 pb-4 text-white lg:sticky lg:top-0 lg:h-dvh lg:pt-24 lg:pb-8">
        <Link
          to="/"
          className="absolute top-5 left-5 z-3 flex items-center gap-2 rounded-md text-lg font-semibold outline-offset-4 focus-visible:outline-2 focus-visible:outline-white lg:left-8 lg:top-8"
        >
          <ShieldCheck className="size-5" aria-hidden /> Task Trail
        </Link>
        <FitText lines={words} pointer={pointer} />
        <Suspense fallback={null}>
          <AuthScene fields={done.length} filled={done.filter(Boolean).length} />
        </Suspense>
      </aside>
      <main className="flex flex-1 items-center justify-center px-5 py-10 sm:px-8">
        <div className="flex w-full max-w-sm flex-col gap-7">
          <div className="flex flex-col gap-2">
            <h1 className="text-3xl font-semibold tracking-tight text-balance wrap-anywhere">{title}</h1>
            {intro && <p className="text-pretty text-muted-foreground">{intro}</p>}
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
