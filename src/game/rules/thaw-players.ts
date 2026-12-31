import { CONFIG } from "../config.ts";
import type { Inputs } from "../input.ts";
import type { Game, Vector } from "../state.ts";

/** The carrier stands next to a frozen player for a while and thaws them. Leaving early resets it. */
export function thawPlayers(game: Game, _inputs: Inputs, seconds: number) {
  // A frozen player can't help anybody, also not themselves.
  const carrier = game.players.find(({ carries, frozen }) => carries === "lantern" && !frozen);
  for (const player of game.players) {
    if (!player.frozen || !carrier || !isNear(carrier.position, player.position)) {
      player.thaw = 0;
      continue;
    }
    player.thaw += seconds;
    if (player.thaw < CONFIG.thawSeconds) continue;
    player.frozen = false;
    player.thaw = 0;
    player.warmth = CONFIG.thawedWarmth;
  }
}

function isNear(a: Vector, b: Vector): boolean {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2) <= CONFIG.reach;
}
