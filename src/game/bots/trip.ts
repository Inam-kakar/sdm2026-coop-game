import { CONFIG } from "../config.ts";
import { distance } from "../island.ts";
import { carrierOf, isLit, lightRadius } from "../light.ts";
import type { Game, Player, Vector } from "../state.ts";

/**
 * Can a gatherer walk to a place and from there back into the light before they freeze? It counts
 * only the part in the dark, and guesses that the way is a bit longer than a straight line.
 * This is asked again in every step, so a bot turns around as soon as the answer is no.
 */
export function isSafeTrip(game: Game, player: Player, place: Vector): boolean {
  const back = darkPart(game, place);
  const far = distance(player.position, place);
  const there = isLit(game, player.position) ? Math.min(far, back) : far;
  const seconds = ((there + back) * CONFIG.bots.detour) / CONFIG.walkSpeed;
  return seconds === 0 || seconds + CONFIG.bots.spareWarmth <= player.warmth;
}

/** How far a place is from the edge of the light. Zero in the light. */
function darkPart(game: Game, place: Vector): number {
  const carrier = carrierOf(game);
  if (!carrier) return 0;
  return Math.max(0, distance(place, carrier.position) - lightRadius(game.oil));
}
