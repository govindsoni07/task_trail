import { isAxiosError } from "axios";

import { api } from "./api";

export type Status =
  | "locked"
  | "open"
  | "in_progress"
  | "submitted"
  | "supervisor_approved"
  | "approved"
  | "rejected"
  | "escalated";
export type Priority = "low" | "medium" | "high" | "urgent";

export type Person = { id: number; full_name: string };
export type TaskLink = { id: number; title: string; status: Status };

export type TaskRow = {
  id: number;
  title: string;
  status: Status;
  priority: Priority;
  deadline: string | null;
  is_overdue: boolean;
  team: { id: number; name: string };
  assigned_to: Person | null;
  prerequisites: TaskLink[];
  checklist_total: number;
  checklist_done: number;
  attempt_no: number | null; // null until the worker sends proof
  submitted_at: string | null;
};

export type ChecklistItem = {
  id: number;
  text: string;
  order: number;
  is_done: boolean;
  done_at: string | null;
  done_by: Person | null;
};

export type Task = TaskRow & {
  description: string;
  reviewer: Person | null;
  created_by: Person | null;
  checklist: ChecklistItem[];
  max_attempts: number;
  created_at: string;
  updated_at: string;
  approved_at: string | null;
};

export type Page<T> = { count: number; next: string | null; previous: string | null; results: T[] };

export type Counts = {
  total: number;
  open: number;
  in_review: number;
  awaiting_final: number;
  escalated: number;
  done: number;
  rejected: number;
  overdue: number;
};
export type WorkerCounts = Person & { counts: Counts };
export type SupervisorCounts = { supervisor: Person | null; counts: Counts; workers: WorkerCounts[] };
export type TaskSummary = { totals: Counts; supervisors: SupervisorCounts[] };

export type UserRow = Person & {
  email: string;
  role: string;
  team: { id: number; name: string } | null;
  supervisor: number | null;
  is_active: boolean;
};

export type NewTask = {
  title: string;
  description: string;
  priority: Priority;
  deadline: string | null;
  assigned_to: number;
  checklist: { text: string }[];
  depends_on: number[];
};

export type TaskQuery = {
  status?: Status[];
  priority?: string;
  assigned_to?: string | number;
  supervisor?: string | number;
  search?: string;
  page?: number;
  page_size?: number;
};

/** The tabs above the task list. Each one covers one or more statuses. */
export const STATUS_TABS = [
  { key: "all", label: "All", count: "total", statuses: [] },
  { key: "open", label: "Open", count: "open", statuses: ["locked", "open", "in_progress", "rejected"] },
  { key: "in_review", label: "In review", count: "in_review", statuses: ["submitted"] },
  { key: "awaiting_final", label: "Awaiting final", count: "awaiting_final", statuses: ["supervisor_approved"] },
  { key: "escalated", label: "Escalated", count: "escalated", statuses: ["escalated"] },
  { key: "done", label: "Done", count: "done", statuses: ["approved"] },
] satisfies { key: string; label: string; count: keyof Counts; statuses: Status[] }[];

/** ?status=open&status=locked, which is how the API takes several values. Empty filters are left out. */
export function toSearchParams(query: TaskQuery): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    for (const v of Array.isArray(value) ? value : [value]) {
      if (v !== undefined && v !== "") params.append(key, String(v));
    }
  }
  return params;
}

/** The worker can still tick the checklist in these states. */
export function canWorkOn(status: Status): boolean {
  return status === "open" || status === "in_progress" || status === "rejected";
}

/** The worker has handed in proof at least once in these states. */
export function hasProof(status: Status): boolean {
  return ["submitted", "supervisor_approved", "approved", "rejected", "escalated"].includes(status);
}

/** It's this person's turn to approve or reject: the task's supervisor first, then a manager. */
export function canReview(task: Pick<Task, "status" | "reviewer">, me: { id: number; role: string }): boolean {
  if (me.role === "manager") return task.status === "supervisor_approved";
  return me.role === "supervisor" && task.status === "submitted" && (task.reviewer?.id ?? me.id) === me.id;
}

/** Names of the tasks a locked task is still waiting for. */
export function waitingOn(task: Pick<TaskRow, "prerequisites">): TaskLink[] {
  return task.prerequisites.filter((p) => p.status !== "approved");
}

/** Turns a DRF error into { field: message }. Anything not tied to a field goes under "form". */
export function apiErrors(error: unknown): Record<string, string> {
  const data: unknown = isAxiosError(error) ? error.response?.data : undefined;
  if (Array.isArray(data)) return { form: String(data[0]) };
  if (!data || typeof data !== "object") return { form: "Can't reach the server. Try again." };
  return Object.fromEntries(
    Object.entries(data).map(([field, value]) => {
      const key = field === "detail" || field === "non_field_errors" ? "form" : field;
      const first: unknown = Array.isArray(value) ? value[0] : value;
      return [key, typeof first === "string" ? first : "Check this field."];
    }),
  );
}

export const listTasks = (query: TaskQuery) =>
  api.get<Page<TaskRow>>("/tasks/", { params: toSearchParams(query) }).then((r) => r.data);
export const getTask = (id: string) => api.get<Task>(`/tasks/${id}/`).then((r) => r.data);
export const getTaskSummary = () => api.get<TaskSummary>("/tasks/summary/").then((r) => r.data);
export const createTask = (task: NewTask) => api.post<Task>("/tasks/", task).then((r) => r.data);
export const reassignTask = (id: number, assigned_to: number) =>
  api.patch<Task>(`/tasks/${id}/`, { assigned_to }).then((r) => r.data);
export const tickItem = (taskId: number, itemId: number, is_done: boolean) =>
  api.patch<ChecklistItem>(`/tasks/${taskId}/checklist/${itemId}/`, { is_done }).then((r) => r.data);
export const listSupervisors = (team: number) =>
  api.get<UserRow[]>("/users/", { params: { role: "supervisor", team, is_active: true } }).then((r) => r.data);
export const listWorkers = () =>
  api.get<UserRow[]>("/users/", { params: { role: "worker", is_active: true } }).then((r) => r.data);
