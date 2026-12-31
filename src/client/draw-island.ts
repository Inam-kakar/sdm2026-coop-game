import type { Vector } from "../game/state.ts";

const COLOURS = {
  water: "#0b1a2b",
  wave: "#17304a",
  shallows: "#12304a",
  shore: "#a08d66",
  land: "#2c4a3a",
  grass: "#3f6650",
  rockSide: "#4a505c",
  rockTop: "#8b93a1",
  rockEdge: "#aab2bf",
  towerSide: "#1b2430",
  tower: "#e9e4d6",
  stripe: "#b8433a",
  lamp: "#ffd97a",
};

/**
 * Draws the whole map on a canvas of its own. That takes longer than one picture of the game may
 * take, but the map stays the same for a round, so the game only has to copy a part of it.
 */
export function createIslandPicture(ground: string, scale: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser can't draw on a canvas");
  const rows = ground.split("\n");
  canvas.width = Math.ceil((rows[0]?.length ?? 0) * scale);
  canvas.height = Math.ceil(rows.length * scale);
  drawWater(context);
  // From here on, one unit is one tile.
  context.scale(scale, scale);
  drawIsland(context, createShapes(rows));
  return canvas;
}

/** Makes the shapes from the rows of the map. "~" is water, "." is ground and "#" is rock. */
function createShapes(rows: string[]) {
  const shapes = {
    waves: new Path2D(),
    /** Lines between the middles of the outer tiles of land. Drawn thick, they make a round shore. */
    shore: new Path2D(),
    /** The tiles inside of the shore. */
    land: new Path2D(),
    grass: new Path2D(),
    rockSides: new Path2D(),
    rockTops: new Path2D(),
    rockEdges: new Path2D(),
  };
  for (const [y, row] of rows.entries()) {
    for (const [x, tile] of [...row].entries()) {
      const spot = scatter(x, y);
      if (tile === "~") {
        if (spot < 0.12) addWave(shapes.waves, x + spot * 4, y + 0.5);
        continue;
      }
      if (isShore(rows, x, y)) addShore(shapes.shore, rows, x, y);
      // Bigger than the tile, so it also fills the gaps between the round ends of the thick lines.
      else shapes.land.rect(x - 0.2, y - 0.2, 1.4, 1.4);
      if (tile === "#") {
        const right = row[x + 1] === "#";
        const below = rows[y + 1]?.[x] === "#";
        addRock(shapes.rockSides, x, y, right, below);
        addRock(shapes.rockTops, x, y - 0.16, right, below);
        shapes.rockEdges.moveTo(x + 0.25, y + 0.35);
        shapes.rockEdges.lineTo(x + 0.4 + spot * 0.3, y + 0.12);
      } else if (spot < 0.25) {
        addGrass(shapes.grass, x + 0.2 + spot * 2, y + 0.6);
      }
    }
  }
  return shapes;
}

function drawIsland(context: CanvasRenderingContext2D, shapes: ReturnType<typeof createShapes>) {
  context.lineCap = "round";
  const fill = (path: Path2D, colour: string) => {
    context.fillStyle = colour;
    context.fill(path);
  };
  const line = (path: Path2D, colour: string, width: number) => {
    context.strokeStyle = colour;
    context.lineWidth = width;
    context.stroke(path);
  };
  line(shapes.waves, COLOURS.wave, 0.07);
  line(shapes.shore, COLOURS.shallows, 3);
  line(shapes.shore, COLOURS.shore, 1.7);
  line(shapes.shore, COLOURS.land, 1.2);
  fill(shapes.land, COLOURS.land);
  line(shapes.grass, COLOURS.grass, 0.06);
  fill(shapes.rockSides, COLOURS.rockSide);
  fill(shapes.rockTops, COLOURS.rockTop);
  line(shapes.rockEdges, COLOURS.rockEdge, 0.07);
}

/** Fills the whole canvas with water, also where the map ends. The context measures in pixels. */
export function drawWater(context: CanvasRenderingContext2D) {
  context.fillStyle = COLOURS.water;
  context.fillRect(0, 0, context.canvas.width, context.canvas.height);
}

/** The glow of the lighthouse. It gets wider and brighter with every shard, up to delivered = 1. */
export function glowOf(delivered: number): { radius: number; strength: number } {
  const part = Math.min(1, Math.max(0, delivered));
  return { radius: 1.4 + 1.8 * part, strength: 0.35 + 0.6 * part };
}

/** Draws the lighthouse from the front. It is lower than the distance to the first player. */
export function drawLighthouse(
  context: CanvasRenderingContext2D,
  { x, y }: Vector,
  delivered: number,
) {
  context.save();
  context.translate(x, y);
  context.scale(0.85, 0.85);

  const { radius, strength } = glowOf(delivered);
  const glow = context.createRadialGradient(0, -1.05, 0.1, 0, -1.05, radius);
  glow.addColorStop(0, `rgb(255 217 122 / ${strength})`);
  glow.addColorStop(1, "rgb(255 217 122 / 0)");
  context.fillStyle = glow;
  context.fillRect(-radius, -1.05 - radius, 2 * radius, 2 * radius);

  context.fillStyle = COLOURS.towerSide;
  context.beginPath();
  context.ellipse(0, 0.4, 0.75, 0.3, 0, 0, 2 * Math.PI);
  context.fill();

  context.fillStyle = COLOURS.tower;
  addTowerPart(context, 0.45, -0.8);
  context.fillStyle = COLOURS.stripe;
  addTowerPart(context, 0.15, -0.1);
  addTowerPart(context, -0.4, -0.62);

  context.fillStyle = COLOURS.towerSide;
  context.fillRect(-0.42, -0.88, 0.84, 0.12);
  context.fillStyle = COLOURS.lamp;
  context.fillRect(-0.22, -1.2, 0.44, 0.32);
  context.fillStyle = COLOURS.stripe;
  context.beginPath();
  context.moveTo(-0.34, -1.18);
  context.lineTo(0, -1.5);
  context.lineTo(0.34, -1.18);
  context.fill();
  context.restore();
}

/** The tower gets smaller to the top, so a part of it is smaller at its own top too. */
function addTowerPart(context: CanvasRenderingContext2D, bottom: number, top: number) {
  const halfWidth = (y: number) => 0.42 + y * 0.16;
  context.beginPath();
  context.moveTo(-halfWidth(bottom), bottom);
  context.lineTo(-halfWidth(top), top);
  context.lineTo(halfWidth(top), top);
  context.lineTo(halfWidth(bottom), bottom);
  context.fill();
}

/** Lines to the next tiles at the shore. The four other sides belong to the tiles before this one. */
function addShore(path: Path2D, rows: string[], x: number, y: number) {
  for (const [nextX, nextY] of [
    [x + 1, y],
    [x - 1, y + 1],
    [x, y + 1],
    [x + 1, y + 1],
  ] as const) {
    if (!isShore(rows, nextX, nextY)) continue;
    path.moveTo(x + 0.5, y + 0.5);
    path.lineTo(nextX + 0.5, nextY + 0.5);
  }
}

/** Is it a tile of land with water beside it, also over a corner? */
function isShore(rows: string[], x: number, y: number): boolean {
  if (isWater(rows, x, y)) return false;
  const near = [-1, 0, 1];
  return near.some((down) => near.some((right) => isWater(rows, x + right, y + down)));
}

/** Everything around the map is water too. */
function isWater(rows: string[], x: number, y: number): boolean {
  return (rows[y]?.[x] ?? "~") === "~";
}

/** One rock. Rocks beside each other become one big rock without a gap. */
function addRock(path: Path2D, x: number, y: number, right: boolean, below: boolean) {
  path.roundRect(x, y, 1, 1, 0.3);
  if (right) path.rect(x + 0.5, y, 1, 1);
  if (below) path.rect(x, y + 0.5, 1, 1);
}

function addWave(path: Path2D, x: number, y: number) {
  path.moveTo(x, y);
  path.quadraticCurveTo(x + 0.2, y - 0.2, x + 0.4, y);
  path.quadraticCurveTo(x + 0.6, y - 0.2, x + 0.8, y);
}

function addGrass(path: Path2D, x: number, y: number) {
  path.moveTo(x, y);
  path.lineTo(x - 0.08, y - 0.2);
  path.moveTo(x + 0.08, y);
  path.lineTo(x + 0.14, y - 0.24);
}

/** A number from 0 to 1 that looks random but is always the same for a tile. */
function scatter(x: number, y: number): number {
  const value = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return value - Math.floor(value);
}
