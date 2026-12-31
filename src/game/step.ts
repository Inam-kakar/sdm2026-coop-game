import type { Inputs } from "./input.ts";
import { movePlayers } from "./rules/move-players.ts";
import { passTime } from "./rules/pass-time.ts";
import { turnPlayers } from "./rules/turn-players.ts";
import { useAction } from "./rules/use-action.ts";
import type { Game } from "./state.ts";

/** The server needs only this file: the step and what goes into it. */
export type { Input } from "./input.ts";

/** One rule of the game. It changes the copy that it gets. */
type Rule = (game: Game, inputs: Inputs, seconds: number) => void;

/**
 * Every rule has a file in rules/ and a line here. The order matters: every rule sees what the
 * rules before it changed.
 */
const RULES: readonly Rule[] = [
  turnPlayers,
  movePlayers,
  useAction, // After walking, so everybody reaches from where they stand now.
  passTime, // The last one, so all other rules see the time from before the step.
];

/** Moves the game forward by some seconds. The old state stays as it was. */
export function step(game: Game, inputs: Inputs, seconds: number): Game {
  if (!(seconds >= 0 && seconds < Number.POSITIVE_INFINITY)) {
    throw new Error(`Time can't move by ${seconds} seconds`);
  }
  const next = structuredClone(game);
  for (const rule of RULES) rule(next, inputs, seconds);
  return next;
}
