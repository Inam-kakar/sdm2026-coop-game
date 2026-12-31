import type { Inputs } from "../input.ts";
import type { Game } from "../state.ts";

/** The lantern always burns, until it is empty. */
export function burnOil(game: Game, _inputs: Inputs, seconds: number) {
  game.oil = Math.max(0, game.oil - seconds);
}
