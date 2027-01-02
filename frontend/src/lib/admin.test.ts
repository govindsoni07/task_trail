import { describe, expect, it, vi } from "vitest";

// The real client needs Supabase keys, which CI doesn't have. These helpers don't use it.
vi.mock("./api", () => ({ api: {} }));

import { filterPeople, supervisorsOf } from "./admin";
import type { UserRow } from "./tasks";

const person = (id: number, full_name: string, role: string, team: number, is_active = true): UserRow => ({
  id,
  full_name,
  email: `${full_name.toLowerCase()}@x.test`,
  role,
  team: { id: team, name: `Team ${team}` },
  supervisor: null,
  is_active,
});
const people = [person(1, "Sam", "supervisor", 1), person(2, "Sue", "supervisor", 1, false), person(3, "Wes", "worker", 2)];
const ids = (rows: UserRow[]) => rows.map((p) => p.id);
const all = { search: "", role: "", team: "", status: "" };

describe("filterPeople", () => {
  it("shows everyone without filters", () => expect(ids(filterPeople(people, all))).toEqual([1, 2, 3]));
  it("searches names and emails", () => expect(ids(filterPeople(people, { ...all, search: " WES@ " }))).toEqual([3]));
  it("combines filters", () => {
    expect(ids(filterPeople(people, { ...all, role: "supervisor", team: "1", status: "off" }))).toEqual([2]);
  });
});

describe("supervisorsOf", () => {
  it("leaves out other teams and people who are off", () => {
    expect(ids(supervisorsOf(people, 1))).toEqual([1]);
    expect(supervisorsOf(people, 2)).toEqual([]);
  });
});
