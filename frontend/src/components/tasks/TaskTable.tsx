import { Link } from "react-router-dom";

import { Avatar } from "@/components/Avatar";
import { type TaskRow, waitingOn } from "@/lib/tasks";
import { Deadline, PriorityTag, StatusBadge } from "./TaskBits";
import { TaskCard } from "./TaskCard";

const HEADINGS = ["Task", "Assignee", "Status", "Priority", "Due", "Waiting on", "Checklist"];

/** The "All tasks" list: a table on desktop, cards on phones. */
export function TaskTable({ tasks }: { tasks: TaskRow[] }) {
  return (
    <>
      <div className="hidden overflow-x-auto rounded-2xl border bg-card lg:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-muted text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              {HEADINGS.map((heading) => (
                <th key={heading} scope="col" className="px-4 py-3 font-medium whitespace-nowrap">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {tasks.map((task) => (
              <tr key={task.id} className="border-t hover:bg-accent/50">
                <td className="max-w-72 px-4 py-3">
                  <Link to={`/tasks/${task.id}`} className="font-medium wrap-anywhere hover:underline">
                    {task.title}
                  </Link>
                  <p className="text-xs text-muted-foreground">{task.team.name}</p>
                </td>
                <td className="px-4 py-3">
                  {task.assigned_to ? (
                    <span className="flex items-center gap-2 whitespace-nowrap">
                      <Avatar name={task.assigned_to.full_name} />
                      {task.assigned_to.full_name}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">Unassigned</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={task.status} />
                </td>
                <td className="px-4 py-3">
                  <PriorityTag priority={task.priority} />
                </td>
                <td className="px-4 py-3">
                  <Deadline task={task} />
                </td>
                <td className="max-w-56 truncate px-4 py-3 text-xs text-muted-foreground">
                  {waitingOn(task)
                    .map((t) => t.title)
                    .join(", ") || "None"}
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-muted-foreground tabular-nums">
                  {task.checklist_done} / {task.checklist_total}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-col gap-3 lg:hidden">
        {tasks.map((task) => (
          <TaskCard key={task.id} task={task} showWorker />
        ))}
      </div>
    </>
  );
}
