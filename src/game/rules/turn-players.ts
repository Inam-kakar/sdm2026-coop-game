import { direction, type Inputs } from "../input.ts";
import type { Game } from "../state.ts";

/** Players look where they want to go, and keep looking there after letting go. */
export function turnPlayers(game: Game, inputs: Inputs) {
  for (const player of game.players) {
    if (player.frozen) continue;
    player.facing = direction(inputs.get(player.id)) ?? player.facing;
  }
}
