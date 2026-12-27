/** Gives the next number from 0 up to, but not including, 1. */
export type Random = () => number;

/**
 * A random source that always gives the same numbers for the same seed (mulberry32).
 * The rules use it instead of Math.random, so a round can be repeated exactly in a test.
 */
export function createRandom(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}
