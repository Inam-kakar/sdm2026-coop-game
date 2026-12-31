import { dropItem } from "../carry.ts";
import { CONFIG } from "../config.ts";
import type { Inputs } from "../input.ts";
import { isLit } from "../light.ts";
import type { Game } from "../state.ts";

/** Gatherers get cold in the dark and warm in the light. Without warmth they freeze. */
export function chillPlayers(game: Game, _inputs: Inputs, seconds: number) {
  for (const player of game.players) {
    // Light alone does not help a frozen player.
    if (player.frozen) continue;
    // The carrier always stands in the middle of the light, so they never get cold.
    if (isLit(game, player.position)) {
      const warmer = player.warmth + CONFIG.warmingSpeed * seconds;
      player.warmth = Math.min(CONFIG.warmthSeconds, warmer);
      continue;
    }
    player.warmth = Math.max(0, player.warmth - seconds);
    if (player.warmth > 0) continue;
    player.frozen = true;
    if (player.carries) dropItem(game, player);
  }
}
