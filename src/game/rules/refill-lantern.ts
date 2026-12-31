import { CONFIG } from "../config.ts";
import type { Inputs } from "../input.ts";
import { distance, freePlace } from "../island.ts";
import { carrierOf } from "../light.ts";
import { createRandom } from "../random.ts";
import type { Game } from "../state.ts";

/** A gatherer beside the carrier fills the lantern with their can. Later a new can appears. */
export function refillLantern(game: Game, _inputs: Inputs, seconds: number) {
  const waits = game.newCans.map((wait) => wait - seconds);
  game.newCans = waits.filter((wait) => wait > 0);
  for (let count = game.newCans.length; count < waits.length; count++) addCan(game);

  const carrier = carrierOf(game);
  if (!carrier) return;
  for (const player of game.players) {
    if (player.frozen || player.carries !== "oil") continue;
    if (distance(player.position, carrier.position) > CONFIG.reach) continue;
    game.oil = CONFIG.oilSeconds;
    player.carries = null;
    game.newCans.push(CONFIG.newCanSeconds);
  }
}

function addCan(game: Game) {
  const random = createRandom(game.seed);
  game.things.push({
    id: `oil-${game.nextThing}`,
    kind: "oil",
    position: freePlace(game.island, game.things, random),
  });
  game.nextThing++;
  // The next can needs other random numbers. The seed is plain data, so the game can be copied.
  game.seed = Math.floor(random() * 2 ** 32);
}
