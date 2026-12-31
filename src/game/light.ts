import { CONFIG } from "./config.ts";
import type { Game, Player, Vector } from "./state.ts";

/** How far the lantern shines with this much oil. It shrinks evenly from full to empty. */
export function lightRadius(oil: number): number {
  const { empty, full } = CONFIG.lightRadius;
  return empty + (full - empty) * (oil / CONFIG.oilSeconds);
}

/** The player with the lantern. */
export function carrierOf(game: Game): Player | undefined {
  return game.players.find(({ carries }) => carries === "lantern");
}

/** Is this place in the light of the lantern? The edge of the circle still is. */
export function isLit(game: Game, position: Vector): boolean {
  const carrier = carrierOf(game);
  if (!carrier) return false;
  const x = position.x - carrier.position.x;
  const y = position.y - carrier.position.y;
  return Math.sqrt(x * x + y * y) <= lightRadius(game.oil);
}
