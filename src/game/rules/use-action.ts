import { dropItem } from "../carry.ts";
import { CONFIG } from "../config.ts";
import type { Inputs } from "../input.ts";
import { distance, type Thing } from "../island.ts";
import type { Game, Player, Vector } from "../state.ts";

/** A press of the action key: empty hands pick something up, full hands drop it. dropItem keeps the lantern. */
export function useAction(game: Game, inputs: Inputs) {
  for (const player of game.players) {
    const act = inputs.get(player.id)?.act === true;
    const pressed = act && !player.acting;
    player.acting = act;
    if (!pressed || player.frozen) continue;
    if (player.carries === null) pickUp(game, player);
    else dropItem(game, player);
  }
}

/** The thing leaves the ground at once, so the next player in the list can't take it too. */
function pickUp(game: Game, player: Player) {
  const thing = nearestThing(game.things, player.position);
  if (!thing) return;
  player.carries = thing.kind;
  game.things = game.things.filter((each) => each !== thing);
}

function nearestThing(things: readonly Thing[], place: Vector): Thing | null {
  let nearest: Thing | null = null;
  let shortest: number = CONFIG.reach;
  for (const thing of things) {
    const far = distance(thing.position, place);
    if (far > shortest || (nearest && far === shortest)) continue;
    shortest = far;
    nearest = thing;
  }
  return nearest;
}
