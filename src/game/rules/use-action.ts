import { dropItem } from "../carry.ts";
import { CONFIG } from "../config.ts";
import type { Inputs } from "../input.ts";
import { distance } from "../island.ts";
import type { Game, Player, Vector } from "../state.ts";

/** A press of the action key: empty hands pick something up, full hands drop it, and the carrier hands the lantern over. */
export function useAction(game: Game, inputs: Inputs, seconds: number) {
  game.handOverWait = Math.max(0, game.handOverWait - seconds);
  for (const player of game.players) {
    const act = inputs.get(player.id)?.act === true;
    const pressed = act && !player.acting;
    player.acting = act;
    if (!pressed || player.frozen) continue;
    if (player.carries === null) pickUp(game, player);
    else if (player.carries === "lantern") handOver(game, player);
    else dropItem(game, player);
  }
}

/** The nearest gatherer with empty hands gets the lantern. Both change in one step, so there is always one carrier. */
function handOver(game: Game, carrier: Player) {
  if (game.handOverWait > 0) return;
  const free = game.players.filter(({ carries, frozen }) => carries === null && !frozen);
  const next = nearest(free, carrier.position);
  if (!next) return;
  next.carries = "lantern";
  carrier.carries = null;
  game.handOverWait = CONFIG.handOverWait;
}

/** The thing leaves the ground at once, so the next player in the list can't take it too. */
function pickUp(game: Game, player: Player) {
  const thing = nearest(game.things, player.position);
  if (!thing) return;
  player.carries = thing.kind;
  game.things = game.things.filter((each) => each !== thing);
}

/** The first one wins when two are equally near. Null when nothing is in reach. */
function nearest<Placed extends { position: Vector }>(
  all: readonly Placed[],
  place: Vector,
): Placed | null {
  let found: Placed | null = null;
  let shortest: number = CONFIG.reach;
  for (const each of all) {
    const far = distance(each.position, place);
    if (far > shortest || (found && far === shortest)) continue;
    shortest = far;
    found = each;
  }
  return found;
}
