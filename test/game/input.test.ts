import { describe, expect, it } from "vitest";
import { direction, type Input } from "../../src/game/input.ts";

const go = (x: number, y: number): Input => ({ move: { x, y }, act: false });

describe("direction", () => {
  it("always has length 1, so nobody gets faster with bigger numbers", () => {
    expect(direction(go(1, 0))).toEqual({ x: 1, y: 0 });
    expect(direction(go(999, 0))).toEqual({ x: 1, y: 0 });
    const diagonal = direction(go(1, 1));
    expect(Math.hypot(diagonal?.x ?? 0, diagonal?.y ?? 0)).toBeCloseTo(1);
  });

  it.each([
    ["no input", undefined],
    ["no key", go(0, 0)],
    ["no number", go(Number.NaN, 1)],
    ["an endless number", go(Number.POSITIVE_INFINITY, 0)],
    ["a number that is too big", go(1e200, 1e200)],
  ])("is null for %s", (_name, input) => {
    expect(direction(input)).toBeNull();
  });
});
