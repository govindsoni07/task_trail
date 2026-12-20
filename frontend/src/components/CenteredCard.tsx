import type { ReactNode } from "react";

export function CenteredCard({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <main className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-xl border p-6 flex flex-col gap-4">
        <h1 className="text-2xl font-bold">{title}</h1>
        {children}
      </div>
    </main>
  );
}
