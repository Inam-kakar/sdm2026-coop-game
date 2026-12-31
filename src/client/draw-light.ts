import { lightRadius } from "../game/light.ts";
import type { Vector } from "../game/state.ts";
import type { ShownPlayer } from "./draw-players.ts";
import { toCanvas, type View } from "./view.ts";

/** Not fully dark, so the bright shore can still be guessed. */
const DARKNESS = "rgb(3 8 16 / 0.86)";

/** How much weaker the flame gets, at most. */
export const FLICKER = 0.3;

/** The circle of the lantern. */
export interface Light {
  center: Vector;
  /** In tiles, the same number that the rules use. */
  radius: number;
  /** How bright the flame is now, from 1 - FLICKER to 1. */
  flame: number;
}

/** The light around the player with the lantern. Null when nobody carries it. */
export function lightOf(
  players: readonly ShownPlayer[],
  oil: number,
  seconds: number,
): Light | null {
  const carrier = players.find(({ carries }) => carries === "lantern");
  if (!carrier) return null;
  return { center: carrier.position, radius: lightRadius(oil), flame: flameAt(seconds) };
}

/**
 * Three waves that do not fit together look like chance. Only the brightness flickers and never
 * the size, because the edge of the circle is a rule of the game.
 */
function flameAt(seconds: number): number {
  const waves = Math.sin(seconds * 9) + Math.sin(seconds * 14.3) + Math.sin(seconds * 23.7);
  return 1 - (FLICKER * (waves + 3)) / 6;
}

/** Covers everything outside of the light. The context has to measure in pixels. */
export function drawDarkness(context: CanvasRenderingContext2D, light: Light | null, view: View) {
  const dark = new Path2D();
  dark.rect(0, 0, context.canvas.width, context.canvas.height);
  if (light) {
    const { x, y } = toCanvas(light.center, view);
    const radius = light.radius * view.scale;
    const circle = new Path2D();
    circle.arc(x, y, radius, 0, 2 * Math.PI);
    const glow = context.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, `rgb(255 205 110 / ${0.35 * light.flame})`);
    glow.addColorStop(1, `rgb(255 170 70 / ${0.08 * light.flame})`);
    context.fillStyle = glow;
    context.fill(circle);
    dark.addPath(circle);
  }
  context.fillStyle = DARKNESS;
  // With "evenodd" the circle inside of the rectangle is a hole.
  context.fill(dark, "evenodd");
}
