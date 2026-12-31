import { CONFIG } from "../config.ts";
import type { Inputs } from "../input.ts";
import { distance } from "../island.ts";
import type { Game } from "../state.ts";

/** A shard counts as soon as its gatherer reaches the lighthouse. Nobody has to press a key. */
export function deliverShards(game: Game, _inputs: Inputs) {
  for (const player of game.players) {
    if (player.frozen || player.carries !== "shard") continue;
    if (distance(player.position, game.island.lighthouse) > CONFIG.reach) continue;
    player.carries = null;
    game.shardsDelivered++;
  }
}
