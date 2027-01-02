/** How wide each letter should be, 0 (narrow) to 1 (wide), so that together they fill `target` exactly. */
export function shareWidth(pull: number[], narrow: number[], wide: number[], target: number): number[] {
  let low = -4;
  let high = 4;
  const at = (base: number) => pull.map((p) => Math.min(1, Math.max(0, base + p)));
  const total = (shares: number[]) => shares.reduce((sum, s, i) => sum + narrow[i] + s * (wide[i] - narrow[i]), 0);
  for (let i = 0; i < 18; i++) {
    const middle = (low + high) / 2;
    if (total(at(middle)) < target) low = middle;
    else high = middle;
  }
  return at(low);
}
