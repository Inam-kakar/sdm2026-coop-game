import type { Inputs } from "./input.ts";
import { burnOil } from "./rules/burn-oil.ts";
import { chillPlayers } from "./rules/chill-players.ts";
import { deliverShards } from "./rules/deliver-shards.ts";
import { endRound } from "./rules/end-round.ts";
import { movePlayers } from "./rules/move-players.ts";
import { passTime } from "./rules/pass-time.ts";
import { refillLantern } from "./rules/refill-lantern.ts";
import { thawPlayers } from "./rules/thaw-players.ts";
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
  burnOil,
  turnPlayers,
  movePlayers,
  chillPlayers,
  thawPlayers, // After the cold, so a thawed gatherer has all the warmth that this gives.
  refillLantern,
  useAction, // After walking, so everybody reaches from where they stand now.
  deliverShards,
  endRound, // After everything that can win or lose the round.
  passTime, // The last one, so all other rules see the time from before the step.
];

/**
 * Moves the game forward by some seconds. The old state stays as it was. A round that has ended
 * does not change any more.
 */
export function step(game: Game, inputs: Inputs, seconds: number): Game {
  if (!(seconds >= 0 && seconds < Number.POSITIVE_INFINITY)) {
    throw new Error(`Time can't move by ${seconds} seconds`);
  }
  const next = structuredClone(game);
  if (next.result) return next;
  for (const rule of RULES) rule(next, inputs, seconds);
  return next;
}
