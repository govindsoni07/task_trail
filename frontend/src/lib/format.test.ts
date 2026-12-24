import { describe, expect, it } from "vitest";

import { formatDeadline, initials, toLocalInput } from "./format";

describe("initials", () => {
  it("uses the first and last name", () => {
    expect(initials("Rohan Mehta")).toBe("RM");
    expect(initials("Asha")).toBe("A");
  });
});

describe("formatDeadline", () => {
  const now = new Date(2026, 11, 23, 9, 0);
  const at = (...args: [number, number, number, number, number]) => new Date(...args).toISOString();

  it("names days close to today", () => {
    expect(formatDeadline(at(2026, 11, 23, 17, 0), now)).toMatch(/^Today, 5:00\sPM$/);
    expect(formatDeadline(at(2026, 11, 24, 0, 30), now)).toMatch(/^Tomorrow, 12:30\sAM$/);
    expect(formatDeadline(at(2026, 11, 22, 23, 0), now)).toMatch(/^Yesterday, 11:00\sPM$/);
  });

  it("shows the date for other days, with the year only when it differs", () => {
    expect(formatDeadline(at(2026, 11, 28, 17, 0), now)).toMatch(/^28 Dec, 5:00\sPM$/);
    expect(formatDeadline(at(2027, 0, 3, 17, 0), now)).toMatch(/^3 Jan 2027, 5:00\sPM$/);
    expect(formatDeadline(null, now)).toBe("No deadline");
  });
});

describe("toLocalInput", () => {
  it("keeps the local time instead of switching to UTC", () => {
    expect(toLocalInput(new Date(2026, 11, 23, 17, 30))).toBe("2026-12-23T17:30");
  });
});
