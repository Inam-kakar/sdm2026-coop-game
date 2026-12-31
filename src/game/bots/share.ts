import { distance, type Thing } from "../island.ts";
import type { Game, Player } from "../state.ts";
import { isSafeTrip } from "./trip.ts";

/**
 * Which thing each gatherer should fetch. The nearest pair comes first, and then both are taken.
 * Every bot works out the same list, so two bots never want the same thing and need no messages.
 * People are in the list too: a bot leaves a shard to the person who is nearer to it.
 */
export function shareOut(
  game: Game,
  gatherers: readonly Player[],
  things: readonly Thing[],
): Map<string, Thing> {
  const pairs = gatherers
    .flatMap((player) => things.map((thing) => ({ player, thing })))
    .filter(({ player, thing }) => isSafeTrip(game, player, thing.position))
    .map((pair) => ({ ...pair, far: distance(pair.player.position, pair.thing.position) }))
    .sort((a, b) => a.far - b.far);
  const shared = new Map<string, Thing>();
  const taken = new Set<string>();
  for (const { player, thing } of pairs) {
    if (shared.has(player.id) || taken.has(thing.id)) continue;
    shared.set(player.id, thing);
    taken.add(thing.id);
  }
  return shared;
}
