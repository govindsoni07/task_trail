import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { AppShell } from "@/components/AppShell";
import { Notice } from "@/components/tasks/TaskBits";
import { Button } from "@/components/ui/button";
import { listActivity } from "@/lib/admin";
import { formatDeadline } from "@/lib/format";

/** Who changed what: people, teams, passwords and task owners. Nobody can edit it. */
export default function ActivityPage() {
  const [page, setPage] = useState(1);
  const activity = useQuery({
    queryKey: ["activity", page],
    queryFn: () => listActivity(page),
    placeholderData: keepPreviousData,
  });

  return (
    <AppShell title="Activity" subtitle="Changes to people, teams and who does each task">
      {activity.isError ? (
        <Notice onRetry={() => activity.refetch()}>Couldn't load the activity.</Notice>
      ) : !activity.data ? (
        <Notice>Loading the activity…</Notice>
      ) : activity.data.count === 0 ? (
        <Notice>Nothing has changed yet. Edits to people and teams will show here.</Notice>
      ) : (
        <>
          <ol className="divide-y rounded-2xl border bg-card">
            {activity.data.results.map((entry) => (
              <li key={entry.id} className="flex flex-col gap-1 px-4 py-3 text-sm sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
                <span className="min-w-0 wrap-anywhere">{entry.text}</span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {entry.actor?.full_name ?? "Someone"}, <time dateTime={entry.created_at}>{formatDeadline(entry.created_at)}</time>
                </span>
              </li>
            ))}
          </ol>
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="lg" disabled={page === 1} onClick={() => setPage(page - 1)}>
              Newer
            </Button>
            <Button variant="outline" size="lg" disabled={!activity.data.next} onClick={() => setPage(page + 1)}>
              Older
            </Button>
          </div>
        </>
      )}
    </AppShell>
  );
}
