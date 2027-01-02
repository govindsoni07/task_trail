import { describe, expect, it } from "vitest";

import { shareWidth } from "./shareWidth";

const narrow = [1, 1, 1];
const wide = [2, 2, 2];
const total = (shares: number[]) => shares.reduce((sum, s, i) => sum + narrow[i] + s * (wide[i] - narrow[i]), 0);

describe("shareWidth", () => {
  it("always fills the line exactly", () => {
    expect(total(shareWidth([0, 0, 0], narrow, wide, 4.5))).toBeCloseTo(4.5, 2);
    expect(total(shareWidth([1.5, 0, -0.2], narrow, wide, 4.5))).toBeCloseTo(4.5, 2);
  });

  it("gives more room to the letter being pulled", () => {
    const [near, far] = shareWidth([0.5, 0, 0], narrow, wide, 4.5);
    expect(near).toBeGreaterThan(far);
  });

  it("never goes past what the font can do", () => {
    expect(shareWidth([0, 0, 0], narrow, wide, 99)).toEqual([1, 1, 1]);
    expect(total(shareWidth([0, 0, 0], narrow, wide, 1))).toBeCloseTo(3);
  });
});
