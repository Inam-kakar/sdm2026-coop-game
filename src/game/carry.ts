import type { Game, Player } from "./state.ts";

/** Puts what a gatherer carries on the ground at their feet. The lantern never lies on the ground. */
export function dropItem(game: Game, player: Player) {
  const kind = player.carries;
  if (kind === null || kind === "lantern") return;
  game.things.push({ id: `${kind}-${game.nextThing}`, kind, position: { ...player.position } });
  game.nextThing++;
  player.carries = null;
}
