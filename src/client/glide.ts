import type { Vector } from "../game/state.ts";

/**
 * The server sends new places about 20 times a second, but the screen draws 60 times or more.
 * A player glides to the newest place in this time. It is twice the time between two
 * updates, so a late one does not stop the movement and small differences even out.
 */
export const GLIDE_SECONDS = 0.1;

/** Nobody walks this many tiles between two updates. It is a new round, so nothing glides. */
export const JUMP_TILES = 2;

/** The way of one player from the place on the screen to the newest place of the server. */
export interface Glide {
  from: Vector;
  to: Vector;
  seconds: number;
}

/** Moves on by some seconds, to a target that may be new. */
export function glideTo(glide: Glide | undefined, target: Vector, seconds: number): Glide {
  if (!glide || Math.hypot(target.x - glide.to.x, target.y - glide.to.y) > JUMP_TILES) {
    return { from: target, to: target, seconds: 0 };
  }
  if (target.x === glide.to.x && target.y === glide.to.y) {
    return { ...glide, seconds: glide.seconds + seconds };
  }
  return { from: placeOf(glide), to: target, seconds };
}

/** Where the player is on the screen now. */
export function placeOf({ from, to, seconds }: Glide): Vector {
  const part = Math.min(1, seconds / GLIDE_SECONDS);
  return { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part };
}
