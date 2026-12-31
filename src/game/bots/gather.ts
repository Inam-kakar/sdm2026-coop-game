import { CONFIG } from "../config.ts";
import { distance, type Thing } from "../island.ts";
import { carrierOf, lightRadius } from "../light.ts";
import type { Game, Player, Vector } from "../state.ts";
import { shareOut } from "./share.ts";
import { isSafeTrip } from "./trip.ts";

/** What a bot wants right now: a place to go to, or null to stand still, and a press of the key. */
export interface Plan {
  goal: Vector | null;
  press: boolean;
}

/**
 * Fetches shards and brings them to the lighthouse. Stays in the light when that is not safe.
 * The one who fetches oil gets no shard, so another bot can have it.
 */
export function gather(game: Game, player: Player, fetchesOil?: string): Plan {
  if (player.carries === "shard") {
    const { lighthouse } = game.island;
    return isSafeTrip(game, player, lighthouse)
      ? { goal: lighthouse, press: false }
      : stayInLight(game, player);
  }
  const shard = shardFor(game, player, fetchesOil);
  return shard ? fetchThing(game, player, shard) : stayInLight(game, player);
}

/** Walks to a thing and picks it up. */
export function fetchThing(game: Game, player: Player, thing: Thing): Plan {
  return { goal: thing.position, press: isInHand(game, player, thing) };
}

function shardFor(game: Game, player: Player, fetchesOil?: string): Thing | undefined {
  const free = game.players.filter(
    ({ id, carries, frozen }) => id !== fetchesOil && carries === null && !frozen,
  );
  const shards = game.things.filter(({ kind }) => kind === "shard");
  return shareOut(game, free, shards).get(player.id);
}

/** The key takes the nearest thing, so a bot presses it only when that is the one it wants. */
function isInHand(game: Game, player: Player, thing: Thing): boolean {
  const far = distance(player.position, thing.position);
  return (
    far <= CONFIG.reach &&
    game.things.every((each) => distance(player.position, each.position) >= far)
  );
}

function stayInLight(game: Game, player: Player): Plan {
  const carrier = carrierOf(game);
  if (!carrier) return { goal: null, press: false };
  const near = lightRadius(game.oil) * CONFIG.bots.followShare;
  const isNear = distance(player.position, carrier.position) <= near;
  return { goal: isNear ? null : carrier.position, press: false };
}
