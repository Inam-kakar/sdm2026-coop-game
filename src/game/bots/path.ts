import { CONFIG } from "../config.ts";
import { type Island, isSolid } from "../island.ts";
import type { Vector } from "../state.ts";

/** What a bot remembers about its way, so it does not have to search again in every step. */
export interface Walk {
  goal: Vector;
  /** The places that are still ahead. The last one is the goal, or the tile next to a solid goal. */
  path: Vector[];
}

const STAND: Vector = { x: 0, y: 0 };

/** A corner of the way counts as reached from here. */
const NEAR = CONFIG.bodyRadius;

/** The next place is never further away than a diagonal, unless something moved the bot. */
const LOST = 2;

const WAYS = [-1, 0, 1].flatMap((y) =>
  [-1, 0, 1].flatMap((x) =>
    x === 0 && y === 0 ? [] : [{ x, y, length: Math.sqrt(x * x + y * y) }],
  ),
);

/**
 * The direction to walk in now, and what to remember for the next step. The bot stands still when
 * it has arrived or when there is no way.
 */
export function walkTo(
  island: Island,
  position: Vector,
  goal: Vector,
  before: Walk | null,
): { move: Vector; walk: Walk } {
  const walk = canGoOn(before, position, goal)
    ? { goal, path: before.path }
    : { goal, path: findPath(island, position, goal) ?? [] };
  const next = walk.path.findIndex((place) => distance(position, place) > NEAR);
  const path = next < 0 ? [] : walk.path.slice(next);
  const target = path[0];
  const move = target ? { x: target.x - position.x, y: target.y - position.y } : STAND;
  return { move, walk: { goal, path } };
}

/**
 * The shortest way over free ground, from the middle of one tile to the next. It leaves out the
 * place where it starts. Null when there is no way. A solid goal like the lighthouse is fine: the
 * way then ends on a tile next to it.
 */
export function findPath(island: Island, start: Vector, goal: Vector): Vector[] | null {
  const from = tileOf(start);
  const to = tileOf(goal);
  const lengths = lengthsTo(island, to, from);
  if (!lengths.has(keyOf(from))) return null;

  const path: Vector[] = [];
  let tile = from;
  while (!isSame(tile, to)) {
    const here = tile;
    const rest = (way: (typeof WAYS)[number]) =>
      way.length + (lengths.get(keyOf(add(here, way))) ?? Number.POSITIVE_INFINITY);
    const [best] = WAYS.filter((way) => isOpen(island, here, way, to)).sort(
      (a, b) => rest(a) - rest(b),
    );
    if (!best) return null;
    tile = add(here, best);
    path.push({ x: tile.x + 0.5, y: tile.y + 0.5 });
  }
  if (isSolid(island, to)) path.pop();
  else path.splice(-1, 1, { ...goal });
  return path;
}

/**
 * How long the shortest way to the goal is, by tile. It searches from the goal and leaves out what
 * is further away than the start, so a short way costs little.
 */
function lengthsTo(island: Island, goal: Vector, start: Vector): Map<number, number> {
  const lengths = new Map([[keyOf(goal), 0]]);
  // The list grows while the loop runs: a tile comes back when a shorter way to it is found.
  const open = [goal];
  for (const tile of open) {
    const length = lengths.get(keyOf(tile)) ?? 0;
    if (length >= (lengths.get(keyOf(start)) ?? Number.POSITIVE_INFINITY)) continue;
    for (const way of WAYS) {
      if (!isOpen(island, tile, way, goal)) continue;
      const next = add(tile, way);
      const key = keyOf(next);
      if ((lengths.get(key) ?? Number.POSITIVE_INFINITY) <= length + way.length) continue;
      lengths.set(key, length + way.length);
      open.push(next);
    }
  }
  return lengths;
}

/** Can a body go from a tile to the one next to it? A diagonal needs both tiles beside it too. */
function isOpen(island: Island, tile: Vector, way: Vector, goal: Vector): boolean {
  const next = add(tile, way);
  if (isSolid(island, next) && !isSame(next, goal)) return false;
  if (way.x === 0 || way.y === 0) return true;
  return !isSolid(island, { x: next.x, y: tile.y }) && !isSolid(island, { x: tile.x, y: next.y });
}

function canGoOn(walk: Walk | null, position: Vector, goal: Vector): walk is Walk {
  const next = walk?.path[0];
  if (!walk || !next) return false;
  return isSame(tileOf(walk.goal), tileOf(goal)) && distance(position, next) < LOST;
}

function keyOf({ x, y }: Vector): number {
  return y * CONFIG.mapSize + x;
}

function tileOf({ x, y }: Vector): Vector {
  return { x: Math.floor(x), y: Math.floor(y) };
}

function add(a: Vector, b: Vector): Vector {
  return { x: a.x + b.x, y: a.y + b.y };
}

function isSame(a: Vector, b: Vector): boolean {
  return a.x === b.x && a.y === b.y;
}

function distance(a: Vector, b: Vector): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
}
