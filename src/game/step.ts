import type { Game, Vector } from "./state.ts";

/** What a person or a bot wants to do. Nothing else ever comes from outside. */
export interface Input {
  /** The direction, for example { x: -1, y: 0 } for left. The length does not matter. */
  move: Vector;
  /** Is the action key down? */
  act: boolean;
}

/** The inputs by player id. A player without an input stands still. */
export type Inputs = ReadonlyMap<string, Input>;

/** One rule of the game. It changes the copy that it gets. */
type Rule = (game: Game, inputs: Inputs, seconds: number) => void;

/** The order matters: every rule sees what the rules before it changed. */
const RULES: readonly Rule[] = [turnPlayers, passTime];

/** Moves the game forward by some seconds. The old state stays as it was. */
export function step(game: Game, inputs: Inputs, seconds: number): Game {
  if (!(seconds >= 0 && seconds < Number.POSITIVE_INFINITY)) {
    throw new Error(`Time can't move by ${seconds} seconds`);
  }
  const next = structuredClone(game);
  for (const rule of RULES) rule(next, inputs, seconds);
  return next;
}

/** The direction of an input with length 1, or null when the player stands still. */
export function direction(input: Input | undefined): Vector | null {
  if (!input) return null;
  const { x, y } = input.move;
  const length = Math.sqrt(x * x + y * y);
  // Also false for NaN and for numbers so big that they overflow.
  if (!(length > 0 && length < Number.POSITIVE_INFINITY)) return null;
  return { x: x / length, y: y / length };
}

function turnPlayers(game: Game, inputs: Inputs) {
  for (const player of game.players) {
    if (player.frozen) continue;
    player.facing = direction(inputs.get(player.id)) ?? player.facing;
  }
}

function passTime(game: Game, _inputs: Inputs, seconds: number) {
  game.timeLeft = Math.max(0, game.timeLeft - seconds);
}
