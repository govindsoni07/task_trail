import { describe, expect, it } from "vitest";

import { homeFor } from "./roles";

describe("homeFor", () => {
  it("sends each role to its own home page", () => {
    expect(homeFor("admin")).toBe("/admin");
    expect(homeFor("manager")).toBe("/manager");
    expect(homeFor("supervisor")).toBe("/supervisor");
    expect(homeFor("worker")).toBe("/worker");
  });

  it("sends unknown or missing roles to login", () => {
    expect(homeFor("ceo")).toBe("/login");
    expect(homeFor(undefined)).toBe("/login");
  });
});
