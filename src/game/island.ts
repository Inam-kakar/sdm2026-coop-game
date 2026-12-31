import { CONFIG } from "./config.ts";
import type { Random } from "./random.ts";
import type { Vector } from "./state.ts";

const WATER = "~";
const GROUND = ".";
const ROCK = "#";

/** One tile is one unit of length. Tile (x, y) covers x to x + 1 and y to y + 1. */
export interface Island {
  /** One text for each row. "~" is water, "." is ground and "#" is rock. */
  ground: string[];
  /** The middle of the lighthouse. Its tile is ground, and nothing lies on it. */
  lighthouse: Vector;
}

export interface Thing {
  id: string;
  kind: "shard" | "oil";
  position: Vector;
}

/** The map while it is built has lists in it, because a text can't be changed. */
type Rows = readonly (string | string[])[];

/** The four sides of a tile. A diagonal is not a way, because two rocks can close it. */
const SIDES = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
] as const;

/** The eight tiles around a tile, in the order of a walk around it. Each one shares a side with the next. */
const AROUND = [
  { x: 0, y: -1 },
  { x: 1, y: -1 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
  { x: -1, y: 1 },
  { x: -1, y: 0 },
  { x: -1, y: -1 },
] as const;

/**
 * Makes an island where every tile of ground can be reached from every other one.
 * It never has to try again: the land starts in one piece, and no rock may cut it.
 */
export function createIsland(random: Random): Island {
  const rows = createLand(random);
  const shift = () => Math.round(between(-CONFIG.lighthouseShift, CONFIG.lighthouseShift, random));
  const middle = Math.floor(CONFIG.mapSize / 2);
  const lighthouse = centerOf({ x: middle + shift(), y: middle + shift() });
  addRocks(rows, lighthouse, random);
  return { ground: rows.map((row) => row.join("")), lighthouse };
}

/** Puts shards and oil cans on free ground, each on a tile of its own. */
export function placeThings(island: Island, shards: number, random: Random): Thing[] {
  const free = placesForThings(island);
  const place = (kind: Thing["kind"], count: number): Thing[] =>
    Array.from({ length: count }, (_, index) => ({
      id: `${kind}-${index + 1}`,
      kind,
      position: takeOne(free, random),
    }));
  return [...place("shard", shards), ...place("oil", CONFIG.oilCans)];
}

/** A random place for one more thing, where nothing lies yet. */
export function freePlace(island: Island, things: readonly Thing[], random: Random): Vector {
  const taken = new Set(things.map(({ position }) => tileName(position)));
  const free = placesForThings(island).filter((place) => !taken.has(tileName(place)));
  return takeOne(free, random);
}

function placesForThings({ ground, lighthouse }: Island): Vector[] {
  return groundTiles(ground)
    .map(centerOf)
    .filter((place) => distance(place, lighthouse) >= CONFIG.thingDistance);
}

function tileName({ x, y }: Vector): string {
  return `${Math.floor(x)} ${Math.floor(y)}`;
}

/** Every player starts on another side of the lighthouse. */
export function startPlace({ lighthouse }: Island, player: number): Vector {
  const side = SIDES[player];
  if (!side) throw new Error(`There is no start place for player ${player}`);
  return {
    x: lighthouse.x + side.x * CONFIG.startDistance,
    y: lighthouse.y + side.y * CONFIG.startDistance,
  };
}

/** Is this a tile that nobody can walk on? Outside of the map everything is solid. */
export function isSolid({ ground, lighthouse }: Island, tile: Vector): boolean {
  const isLighthouse = tile.x === Math.floor(lighthouse.x) && tile.y === Math.floor(lighthouse.y);
  return isLighthouse || !isGround(ground, tile);
}

/**
 * One big circle with smaller ones around it, which makes an uneven shore. The middle of each
 * small circle is inside the big one, so the land is always in one piece.
 */
function createLand(random: Random): string[][] {
  const { mapSize, islandRadius, capes, capeRadius, capeDistance } = CONFIG;
  const middle = mapSize / 2;
  const circles: (Vector & { radius: number })[] = [{ x: middle, y: middle, radius: islandRadius }];
  for (let count = 0; count < capes; count++) {
    circles.push({
      x: middle + between(-capeDistance, capeDistance, random),
      y: middle + between(-capeDistance, capeDistance, random),
      radius: between(capeRadius.min, capeRadius.max, random),
    });
  }
  return Array.from({ length: mapSize }, (_, y) =>
    Array.from({ length: mapSize }, (_, x) => {
      const center = centerOf({ x, y });
      return circles.some((circle) => distance(center, circle) < circle.radius) ? GROUND : WATER;
    }),
  );
}

/** Adds groups of rocks until enough of the land is rock, or until every tile had its turn. */
function addRocks(rows: string[][], lighthouse: Vector, random: Random) {
  const tiles = groundTiles(rows);
  let left = Math.floor(tiles.length * CONFIG.rockShare);
  while (left > 0 && tiles.length > 0) {
    // Two random numbers multiplied are often small, so there are more small groups than big ones.
    const size = Math.ceil(random() * random() * CONFIG.rockGroup);
    left -= addGroup(rows, lighthouse, takeOne(tiles, random), Math.min(size, left), random);
  }
}

/** Tries to put a group of rocks around a tile. Returns how many rocks it really added. */
function addGroup(
  rows: string[][],
  lighthouse: Vector,
  first: Vector,
  size: number,
  random: Random,
): number {
  const group: Vector[] = [];
  let tile = first;
  for (let count = 0; count < size; count++) {
    if (canBeRock(rows, lighthouse, tile)) {
      setRock(rows, tile);
      group.push(tile);
    }
    const from = group[Math.floor(random() * group.length)] ?? first;
    const side = SIDES[Math.floor(random() * SIDES.length)] ?? SIDES[0];
    tile = { x: from.x + side.x, y: from.y + side.y };
  }
  return group.length;
}

/**
 * A rock is fine when the free tiles around it hang together, because then everybody can walk
 * around it. That is so when free and blocked change at most twice on the way around the tile.
 */
function canBeRock(rows: string[][], lighthouse: Vector, tile: Vector): boolean {
  if (!isGround(rows, tile)) return false;
  if (distance(centerOf(tile), lighthouse) <= CONFIG.startDistance + 1) return false;
  const free = AROUND.map(({ x, y }) => isGround(rows, { x: tile.x + x, y: tile.y + y }));
  const changes = free.filter((value, index) => value !== free[(index + 1) % free.length]);
  return changes.length <= 2;
}

function setRock(rows: string[][], { x, y }: Vector) {
  const row = rows[y];
  if (row) row[x] = ROCK;
}

function isGround(rows: Rows, { x, y }: Vector): boolean {
  return rows[y]?.[x] === GROUND;
}

function groundTiles(rows: Rows): Vector[] {
  const tiles: Vector[] = [];
  for (const [y, row] of rows.entries()) {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === GROUND) tiles.push({ x, y });
    }
  }
  return tiles;
}

function centerOf({ x, y }: Vector): Vector {
  return { x: x + 0.5, y: y + 0.5 };
}

export function distance(a: Vector, b: Vector): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
}

function between(min: number, max: number, random: Random): number {
  return min + random() * (max - min);
}

/** Takes a random entry out of the list, so nobody can get it a second time. */
function takeOne(list: Vector[], random: Random): Vector {
  const [taken] = list.splice(Math.floor(random() * list.length), 1);
  if (!taken) throw new Error("There is no free place left on the island");
  return taken;
}
