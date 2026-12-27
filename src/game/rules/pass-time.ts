import type { Inputs } from "../input.ts";
import type { Game } from "../state.ts";

/** The clock of the round runs down and stops at zero. */
export function passTime(game: Game, _inputs: Inputs, seconds: number) {
  game.timeLeft = Math.max(0, game.timeLeft - seconds);
}
