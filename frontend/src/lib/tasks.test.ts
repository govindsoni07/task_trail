import { AxiosError, type AxiosResponse } from "axios";
import { describe, expect, it, vi } from "vitest";

// The real client needs Supabase keys, which CI doesn't have. These helpers don't use it.
vi.mock("./api", () => ({ api: {} }));

import { apiErrors, canReview, canWorkOn, STATUS_TABS, toSearchParams, waitingOn } from "./tasks";

function errorWith(data: unknown) {
  return new AxiosError("bad", "400", undefined, undefined, { status: 400, data } as AxiosResponse);
}

describe("toSearchParams", () => {
  it("repeats status and leaves out empty filters", () => {
    const params = toSearchParams({ status: ["open", "locked"], search: "", supervisor: 3, page: 2 });
    expect(params.toString()).toBe("status=open&status=locked&supervisor=3&page=2");
  });
});

describe("STATUS_TABS", () => {
  it("puts every status in exactly one tab", () => {
    const all = STATUS_TABS.flatMap((tab) => tab.statuses);
    expect([...all].sort()).toEqual(
      ["approved", "escalated", "in_progress", "locked", "open", "rejected", "submitted", "supervisor_approved"],
    );
  });
});

describe("canReview", () => {
  const priya = { id: 3, full_name: "Priya Sharma" };
  const supervisor = { id: 3, role: "supervisor" };
  const manager = { id: 2, role: "manager" };

  it("is the task's supervisor first, then the manager", () => {
    expect(canReview({ status: "submitted", reviewer: priya }, supervisor)).toBe(true);
    expect(canReview({ status: "submitted", reviewer: priya }, manager)).toBe(false);
    expect(canReview({ status: "supervisor_approved", reviewer: priya }, supervisor)).toBe(false);
    expect(canReview({ status: "supervisor_approved", reviewer: priya }, manager)).toBe(true);
  });

  it("leaves out other supervisors, workers and admins", () => {
    expect(canReview({ status: "submitted", reviewer: priya }, { id: 4, role: "supervisor" })).toBe(false);
    expect(canReview({ status: "submitted", reviewer: priya }, { id: 5, role: "worker" })).toBe(false);
    expect(canReview({ status: "supervisor_approved", reviewer: priya }, { id: 1, role: "admin" })).toBe(false);
  });
});

describe("canWorkOn", () => {
  it("stops the worker on locked and handed-in tasks", () => {
    expect(["open", "in_progress", "rejected"].every((s) => canWorkOn(s as never))).toBe(true);
    expect(["locked", "submitted", "approved"].some((s) => canWorkOn(s as never))).toBe(false);
  });
});

describe("waitingOn", () => {
  it("skips prerequisites that are already approved", () => {
    const prerequisites = [
      { id: 1, title: "Isolate pump", status: "approved" as const },
      { id: 2, title: "Inspect pump", status: "open" as const },
    ];
    expect(waitingOn({ prerequisites }).map((t) => t.title)).toEqual(["Inspect pump"]);
  });
});

describe("apiErrors", () => {
  it("maps field errors and general errors", () => {
    expect(apiErrors(errorWith({ title: ["This field is required."] }))).toEqual({
      title: "This field is required.",
    });
    expect(apiErrors(errorWith({ detail: "Not allowed." }))).toEqual({ form: "Not allowed." });
    expect(apiErrors(errorWith(["This task is locked."]))).toEqual({ form: "This task is locked." });
    expect(apiErrors(new Error("offline")).form).toContain("Can't reach the server");
  });
});
