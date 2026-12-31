import { CONFIG } from "../config.ts";
import { direction, type Inputs } from "../input.ts";
import { type Island, isSolid } from "../island.ts";
import type { Game, Vector } from "../state.ts";

/** A walk is cut into parts of this length, so nobody jumps over a rock or lands inside one. */
const LONGEST_PART = CONFIG.bodyRadius / 2;

/** Everybody walks where they want to go. Rocks, water and the lighthouse push them back out. */
export function movePlayers(game: Game, inputs: Inputs, seconds: number) {
  // No walk is longer than a whole round, or a huge number of seconds would keep the loop busy.
  const length = CONFIG.walkSpeed * Math.min(seconds, CONFIG.roundSeconds);
  for (const player of game.players) {
    const way = direction(inputs.get(player.id));
    if (player.frozen || !way) continue;
    player.position = walk(game.island, player.position, way, length);
  }
}

function walk(island: Island, start: Vector, way: Vector, length: number): Vector {
  const parts = Math.ceil(length / LONGEST_PART);
  let body = start;
  for (let count = 0; count < parts; count++) {
    body = {
      x: body.x + (way.x * length) / parts,
      y: body.y + (way.y * length) / parts,
    };
    // Twice, because in a corner there are two walls. More can't be so near at the same time.
    body = pushOut(island, pushOut(island, body));
  }
  return body;
}

/**
 * Moves the body straight away from the nearest solid point until it only touches it. This takes
 * away the part of the walk that goes into the wall. The part along the wall stays: a slide.
 */
function pushOut(island: Island, body: Vector): Vector {
  const point = nearestSolidPoint(island, body);
  if (!point) return body;
  const away = { x: body.x - point.x, y: body.y - point.y };
  const distance = Math.sqrt(away.x ** 2 + away.y ** 2);
  if (distance >= CONFIG.bodyRadius) return body;
  const stretch = CONFIG.bodyRadius / distance;
  return { x: point.x + away.x * stretch, y: point.y + away.y * stretch };
}

/** Looks only at the tiles around the body, because it is smaller than a tile. */
function nearestSolidPoint(island: Island, body: Vector): Vector | null {
  let nearest: Vector | null = null;
  let shortest = Number.POSITIVE_INFINITY;
  for (let y = Math.floor(body.y) - 1; y <= Math.floor(body.y) + 1; y++) {
    for (let x = Math.floor(body.x) - 1; x <= Math.floor(body.x) + 1; x++) {
      if (!isSolid(island, { x, y })) continue;
      const point = { x: clamp(body.x, x, x + 1), y: clamp(body.y, y, y + 1) };
      const distance = (body.x - point.x) ** 2 + (body.y - point.y) ** 2;
      if (distance >= shortest) continue;
      shortest = distance;
      nearest = point;
    }
  }
  return nearest;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
