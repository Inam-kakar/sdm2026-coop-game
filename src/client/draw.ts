import type { Vector } from "../game/state.ts";
import { drawLighthouse, drawWater } from "./draw-island.ts";
import { drawName, drawPlayer, type ShownPlayer } from "./draw-players.ts";
import type { View } from "./view.ts";

/** Everything that is on the screen at one moment. */
export interface Picture {
  island: HTMLCanvasElement;
  lighthouse: Vector;
  players: ShownPlayer[];
}

/** Draws one picture over the old one. */
export function draw(
  context: CanvasRenderingContext2D,
  { island, lighthouse, players }: Picture,
  view: View,
  pixelRatio: number,
) {
  drawWater(context);
  context.drawImage(island, view.shift.x, view.shift.y);

  // From here on, one unit is one tile.
  context.setTransform(view.scale, 0, 0, view.scale, view.shift.x, view.shift.y);
  // What is further down on the screen is nearer, so it comes later and covers the rest.
  const behind = players.filter(({ position }) => position.y < lighthouse.y);
  const before = players.filter(({ position }) => position.y >= lighthouse.y);
  for (const player of behind) drawPlayer(context, player);
  drawLighthouse(context, lighthouse);
  for (const player of before) drawPlayer(context, player);
  context.resetTransform();

  // Names come last, so nothing hides them.
  for (const player of players) drawName(context, player, view, pixelRatio);
}
