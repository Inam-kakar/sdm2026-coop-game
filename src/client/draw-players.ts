import type { Vector } from "../game/state.ts";
import { toCanvas, type View } from "./view.ts";

/** Yellow, blue, orange and white also look different to people with colour blindness. */
const COLOURS = ["#f5e663", "#4aa8ff", "#f96a28", "#f0f0f5"];
const OUTLINE = "#0b1a2b";
const RADIUS = 0.38;
/** Names stay readable in a small window. In pixels of the page. */
const SMALLEST_NAME = 12;

export interface ShownPlayer {
  number: number;
  position: Vector;
  facing: Vector;
  /** "lantern", "shard" or "oil", or "" for empty hands. */
  carries: string;
  /** Is it the player of this browser? */
  own: boolean;
}

export function colourOf(player: number): string {
  return COLOURS[player - 1] ?? "#ffffff";
}

export function nameOf({ number, own }: ShownPlayer): string {
  return own ? `Player ${number} (you)` : `Player ${number}`;
}

/** Draws a circle with a beak that shows the direction. The context has to measure in tiles. */
export function drawPlayer(context: CanvasRenderingContext2D, player: ShownPlayer) {
  context.save();
  context.translate(player.position.x, player.position.y);
  if (player.own) {
    context.strokeStyle = "#ffffff";
    context.lineWidth = 0.07;
    context.beginPath();
    context.arc(0, 0, RADIUS + 0.32, 0, 2 * Math.PI);
    context.stroke();
  }
  context.rotate(Math.atan2(player.facing.y, player.facing.x));
  context.fillStyle = colourOf(player.number);
  context.strokeStyle = OUTLINE;
  context.lineWidth = 0.08;
  context.lineJoin = "round";
  context.beginPath();
  context.arc(0, 0, RADIUS, 0.5, -0.5);
  context.lineTo(RADIUS + 0.2, 0);
  context.closePath();
  context.fill();
  context.stroke();

  context.fillStyle = OUTLINE;
  context.beginPath();
  context.arc(0.14, -0.13, 0.06, 0, 2 * Math.PI);
  context.arc(0.14, 0.13, 0.06, 0, 2 * Math.PI);
  context.fill();
  context.restore();
}

/** Writes the name over the player. The context has to measure in pixels, so the text is sharp. */
export function drawName(
  context: CanvasRenderingContext2D,
  player: ShownPlayer,
  view: View,
  pixelRatio: number,
) {
  const size = Math.round(Math.max(SMALLEST_NAME * pixelRatio, view.scale * 0.42));
  const { x, y } = toCanvas({ x: player.position.x, y: player.position.y - 0.85 }, view);
  context.font = `600 ${size}px system-ui, sans-serif`;
  context.textAlign = "center";
  context.lineJoin = "round";
  context.lineWidth = size / 4;
  context.strokeStyle = OUTLINE;
  context.strokeText(nameOf(player), x, y);
  context.fillStyle = colourOf(player.number);
  context.fillText(nameOf(player), x, y);
}
