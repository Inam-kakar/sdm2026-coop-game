import { CONFIG } from "../config.ts";
import { distance } from "../island.ts";
import { isLit } from "../light.ts";
import type { Game, Player, Vector } from "../state.ts";
import type { Plan } from "./gather.ts";
import { needsOil } from "./oil.ts";

/** Carries the lantern to where the team needs the light. */
export function lead(game: Game, player: Player): Plan {
  return { goal: goalOf(game, player), press: false };
}

/** The most urgent thing comes first. Null means that the carrier waits. */
function goalOf(game: Game, player: Player): Vector | null {
  const gatherers = game.players.filter(({ id }) => id !== player.id);
  const awake = gatherers.filter(({ frozen }) => !frozen);
  const nearest = (places: readonly { position: Vector }[]) => nearestTo(player.position, places);

  const frozen = nearest(gatherers.filter((each) => each.frozen));
  if (frozen) return frozen;
  const oil = nearest(awake.filter(({ carries }) => carries === "oil"));
  if (oil) return oil;
  if (awake.some(({ position }) => !isLit(game, position))) return null;

  const loaded = awake.filter(({ carries }) => carries === "shard").length;
  const can = nearest(game.things.filter(({ kind }) => kind === "oil"));
  if (can && needsOil(game) && (loaded < awake.length || game.oil <= CONFIG.bots.urgentOil))
    return can;

  const { lighthouse } = game.island;
  const shard = nearest(game.things.filter(({ kind }) => kind === "shard"));
  const isEnough = loaded === awake.length || game.shardsDelivered + loaded >= game.shardsNeeded;
  if (!shard || (loaded > 0 && isEnough)) return lighthouse;
  const isHomeNearer = distance(player.position, lighthouse) <= distance(player.position, shard);
  return loaded > 0 && isHomeNearer ? lighthouse : shard;
}

function nearestTo(from: Vector, places: readonly { position: Vector }[]): Vector | null {
  const [first] = places
    .map(({ position }) => position)
    .sort((a, b) => distance(from, a) - distance(from, b));
  return first ?? null;
}
