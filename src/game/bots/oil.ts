import { CONFIG } from "../config.ts";
import type { Thing } from "../island.ts";
import { carrierOf } from "../light.ts";
import type { Game, Player } from "../state.ts";
import { fetchThing, type Plan } from "./gather.ts";
import { shareOut } from "./share.ts";

/** The one gatherer who fetches oil, and their can. Null when nobody has to go. */
export interface OilRun {
  player: Player;
  can: Thing;
}

/** Should somebody get a can? Not when one is already on its way to the carrier. */
export function needsOil(game: Game): boolean {
  return game.oil <= CONFIG.bots.lowOil && !game.players.some(({ carries }) => carries === "oil");
}

/** Every bot finds the same gatherer here, so only one goes and the others gather shards. */
export function oilRun(game: Game): OilRun | null {
  if (!needsOil(game)) return null;
  const awake = game.players.filter(({ carries, frozen }) => carries !== "lantern" && !frozen);
  const free = awake.filter(({ carries }) => carries === null);
  // With full hands everywhere, one of them has to leave a shard behind, but only in need.
  const able = free.length > 0 || game.oil > CONFIG.bots.urgentOil ? free : awake;
  const cans = game.things.filter(({ kind }) => kind === "oil");
  // The nearest pair is the first one in the list.
  const [first] = shareOut(game, able, cans);
  const player = able.find(({ id }) => id === first?.[0]);
  return first && player ? { player, can: first[1] } : null;
}

/** What a bot does about the oil. Null when that is not its job now. */
export function bringOil(game: Game, player: Player, run: OilRun | null): Plan | null {
  if (player.carries === "oil") {
    // The lantern is filled as soon as the carrier is in reach.
    return { goal: carrierOf(game)?.position ?? null, press: false };
  }
  if (run?.player.id !== player.id) return null;
  if (player.carries === "shard") return { goal: null, press: true };
  return fetchThing(game, player, run.can);
}
