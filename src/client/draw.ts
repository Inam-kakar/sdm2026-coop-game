import type { Vector } from "../game/state.ts";
import { drawLighthouse, drawWater } from "./draw-island.ts";
import { drawDarkness, type Light } from "./draw-light.ts";
import { drawName, drawPlayer, type ShownPlayer } from "./draw-players.ts";
import { drawCarried, drawThing, type ShownThing } from "./draw-things.ts";
import type { IslandPicture } from "./island-keeper.ts";
import type { View } from "./view.ts";

/** Everything that is on the screen at one moment. */
export interface Picture {
  /** It may be drawn for another size, while the size of the window changes. */
  island: IslandPicture<HTMLCanvasElement>;
  lighthouse: Vector;
  /** The part of the needed shards that is already there, from 0 to 1. */
  delivered: number;
  things: ShownThing[];
  players: ShownPlayer[];
  light: Light | null;
}

/** Draws one picture over the old one. */
export function draw(
  context: CanvasRenderingContext2D,
  { island, lighthouse, delivered, things, players, light }: Picture,
  view: View,
  pixelRatio: number,
) {
  drawWater(context);
  const { picture, scale } = island;
  const stretch = view.scale / scale;
  const [width, height] = [picture.width * stretch, picture.height * stretch];
  context.drawImage(picture, view.shift.x, view.shift.y, width, height);

  // From here on, one unit is one tile.
  context.setTransform(view.scale, 0, 0, view.scale, view.shift.x, view.shift.y);
  for (const thing of things) drawThing(context, thing);
  // What is further down on the screen is nearer, so it comes later and covers the rest.
  const behind = players.filter(({ position }) => position.y < lighthouse.y);
  const before = players.filter(({ position }) => position.y >= lighthouse.y);
  for (const player of behind) drawPlayerWithThing(context, player);
  drawLighthouse(context, lighthouse, delivered);
  for (const player of before) drawPlayerWithThing(context, player);
  context.resetTransform();

  drawDarkness(context, light, view);
  // Names come last, so nothing hides them and friends find each other in the dark.
  for (const player of players) drawName(context, player, view, pixelRatio);
}

function drawPlayerWithThing(context: CanvasRenderingContext2D, player: ShownPlayer) {
  drawPlayer(context, player);
  drawCarried(context, player.position, player.carries);
}
