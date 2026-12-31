import type { Vector } from "../game/state.ts";

/** So many tiles fit into the shorter side of the window, so every player sees about the same. */
const TILES_ON_SHORT_SIDE = 20;

export interface Size {
  width: number;
  height: number;
}

/** Where the map is on the canvas: a point of the map times the scale, plus the shift. */
export interface View {
  /** Pixels of one tile. */
  scale: number;
  shift: Vector;
}

/** The pixels a canvas needs, so that each one is exactly one pixel of the screen. */
export function canvasSize(page: Size, pixelRatio: number): Size {
  return {
    width: Math.max(1, Math.round(page.width * pixelRatio)),
    height: Math.max(1, Math.round(page.height * pixelRatio)),
  };
}

/** Puts a point of the map into the middle of the canvas. Whole pixels keep the island sharp. */
export function viewOn(center: Vector, canvas: Size): View {
  const scale = Math.min(canvas.width, canvas.height) / TILES_ON_SHORT_SIDE;
  return {
    scale,
    shift: {
      x: Math.round(canvas.width / 2 - center.x * scale),
      y: Math.round(canvas.height / 2 - center.y * scale),
    },
  };
}

/** The place of a point of the map on the canvas, in pixels. */
export function toCanvas({ x, y }: Vector, { scale, shift }: View): Vector {
  return { x: x * scale + shift.x, y: y * scale + shift.y };
}
