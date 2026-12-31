import type { Vector } from "./state.ts";

/** What a person or a bot wants to do. Nothing else ever comes from outside. */
export interface Input {
  /** The direction, for example { x: -1, y: 0 } for left. The length does not matter. */
  move: Vector;
  /** Is the action key down? */
  act: boolean;
}

/** The inputs by player id. A player without an input stands still. */
export type Inputs = ReadonlyMap<string, Input>;

/** The direction of an input with length 1, or null when the player stands still. */
export function direction(input: Input | undefined): Vector | null {
  if (!input) return null;
  const { x, y } = input.move;
  const length = Math.sqrt(x * x + y * y);
  // Also false for NaN and for numbers so big that they overflow.
  if (!(length > 0 && length < Number.POSITIVE_INFINITY)) return null;
  return { x: x / length, y: y / length };
}
