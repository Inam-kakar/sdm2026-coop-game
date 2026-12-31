import type { Vector } from "../game/state.ts";

const OUTLINE = "#0b1a2b";
const COLOURS = {
  shard: "#9be8ff",
  shardLight: "#e4faff",
  oil: "#d98032",
  oilLight: "#ffc27a",
  lantern: "#ffd97a",
  metal: "#c9ced8",
};

/** Things in the hand are smaller than things on the ground, so the player stays visible. */
const IN_HAND = 0.7;
/** Where the hand is: beside the body, and not at the side where the name is. */
const HAND: Vector = { x: 0.42, y: 0.12 };

export interface ShownThing {
  /** "shard", "oil" or "lantern". Anything else, like empty hands, draws nothing. */
  kind: string;
  position: Vector;
}

/** Draws a thing. Each kind has its own shape, not only its own colour. The unit is one tile. */
export function drawThing(context: CanvasRenderingContext2D, { kind, position }: ShownThing) {
  const drawKind = SHAPES[kind];
  if (!drawKind) return;
  context.save();
  context.translate(position.x, position.y);
  context.strokeStyle = OUTLINE;
  context.lineWidth = 0.06;
  context.lineJoin = "round";
  drawKind(context);
  context.restore();
}

/** Draws what a player carries over their body. */
export function drawCarried(context: CanvasRenderingContext2D, player: Vector, kind: string) {
  context.save();
  context.translate(player.x + HAND.x, player.y + HAND.y);
  context.scale(IN_HAND, IN_HAND);
  drawThing(context, { kind, position: { x: 0, y: 0 } });
  context.restore();
}

const SHAPES: Partial<Record<string, (context: CanvasRenderingContext2D) => void>> = {
  /** A tall crystal with sharp points. */
  shard(context) {
    polygon(context, COLOURS.shard, [
      [0, -0.45],
      [0.22, -0.08],
      [0.1, 0.35],
      [-0.12, 0.35],
      [-0.22, -0.08],
    ]);
    context.stroke();
    polygon(context, COLOURS.shardLight, [
      [0, -0.38],
      [0.03, 0.28],
      [-0.09, 0.28],
      [-0.16, -0.07],
    ]);
  },
  /** A wide can with a spout and a handle. */
  oil(context) {
    context.beginPath();
    context.arc(-0.3, 0.08, 0.14, 0, 2 * Math.PI);
    context.stroke();
    polygon(context, COLOURS.oil, [
      [0.1, -0.12],
      [0.42, -0.34],
      [0.48, -0.26],
      [0.24, 0.1],
    ]);
    context.stroke();
    context.fillStyle = COLOURS.oil;
    context.beginPath();
    context.roundRect(-0.28, -0.14, 0.52, 0.46, 0.07);
    context.fill();
    context.stroke();
    context.fillStyle = COLOURS.oilLight;
    context.fillRect(-0.2, 0.02, 0.36, 0.12);
  },
  /** A lamp with a roof and a ring to hold it. */
  lantern(context) {
    context.beginPath();
    context.arc(0, -0.38, 0.1, 0, 2 * Math.PI);
    context.stroke();
    context.fillStyle = COLOURS.lantern;
    context.beginPath();
    context.roundRect(-0.19, -0.2, 0.38, 0.5, 0.06);
    context.fill();
    context.stroke();
    polygon(context, COLOURS.metal, [
      [-0.26, -0.17],
      [0, -0.36],
      [0.26, -0.17],
    ]);
    context.stroke();
  },
};

/** Fills a shape with straight sides. The path stays, so the caller can draw its edge. */
function polygon(
  context: CanvasRenderingContext2D,
  colour: string,
  corners: readonly (readonly [number, number])[],
) {
  context.fillStyle = colour;
  context.beginPath();
  for (const [x, y] of corners) context.lineTo(x, y);
  context.closePath();
  context.fill();
}
