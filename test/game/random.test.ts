import { describe, expect, it } from "vitest";
import { createRandom } from "../../src/game/random.ts";

const take = (seed: number, count: number) => {
  const random = createRandom(seed);
  return Array.from({ length: count }, () => random());
};

describe("createRandom", () => {
  it("repeats the same numbers for the same seed", () => {
    expect(take(42, 100)).toEqual(take(42, 100));
  });

  it("gives other numbers for another seed", () => {
    expect(take(42, 10)).not.toEqual(take(43, 10));
  });

  it("stays from 0 up to, but not including, 1", () => {
    for (const value of take(7, 10_000)) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it("spreads the numbers evenly", () => {
    const buckets = Array.from({ length: 10 }, () => 0);
    for (const value of take(1, 10_000)) {
      const bucket = Math.floor(value * 10);
      buckets[bucket] = (buckets[bucket] ?? 0) + 1;
    }
    for (const size of buckets) expect(Math.abs(size - 1000)).toBeLessThan(150);
  });
});
