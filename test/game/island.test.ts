import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/game/config.ts";
import { createIsland, placeThings, startPlace } from "../../src/game/island.ts";
import { createRandom } from "../../src/game/random.ts";
import { createGame, type Game, type Vector } from "../../src/game/state.ts";

const SEEDS = 200;
const IDS = ["a", "b", "c", "d"];

/** A tile as one number, because that is fast: x = 3 and y = 12 is 1203. */
const tileOf = ({ x, y }: Vector) => Math.floor(y) * 100 + Math.floor(x);
const middleOfTile = ({ x, y }: Vector) => x % 1 === 0.5 && y % 1 === 0.5;
const distance = (a: Vector, b: Vector) => Math.hypot(a.x - b.x, a.y - b.y);

/** All tiles of ground that somebody can walk to, over the four sides of a tile. */
function reachable(ground: readonly string[], start: Vector): Set<number> {
  const found = new Set<number>();
  const open = [{ x: Math.floor(start.x), y: Math.floor(start.y) }];
  for (let tile = open.pop(); tile; tile = open.pop()) {
    const { x, y } = tile;
    if (ground[y]?.[x] !== "." || found.has(tileOf(tile))) continue;
    found.add(tileOf(tile));
    open.push({ x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 });
  }
  return found;
}

const count = (ground: readonly string[], sign: string) => ground.join("").split(sign).length - 1;

/** Everything that makes a map bad. A list is much faster than one expect for each tile. */
function problemsOf({ island, things, players, shardsNeeded }: Game): string[] {
  const { ground, lighthouse } = island;
  const problems: string[] = [];
  const check = (good: boolean, problem: string) => good || problems.push(problem);

  const size = CONFIG.mapSize;
  check(ground.length === size && ground.every((row) => row.length === size), "wrong size");
  check(/^[~.#]+$/.test(ground.join("")), "unknown sign");
  const border = [ground[0], ground.at(-1), ...ground.map((row) => `${row[0]}${row.at(-1)}`)];
  check(/^~+$/.test(border.join("")), "no water at the border");
  check(count(ground, "#") > 0, "no rocks");

  const middle = { x: size / 2, y: size / 2 };
  check(distance(lighthouse, middle) < size / 6, "lighthouse not in the middle region");

  const found = reachable(ground, lighthouse);
  check(found.size === count(ground, "."), "ground that nobody can reach");
  for (const { id, position } of [...things, ...players]) {
    check(found.has(tileOf(position)), `${id} can't be reached`);
    check(middleOfTile(position), `${id} is not in the middle of its tile`);
  }
  for (const { id, position } of things) {
    check(distance(position, lighthouse) >= CONFIG.thingDistance, `${id} is too near`);
  }
  for (const { id, position } of players) {
    check(distance(position, lighthouse) === CONFIG.startDistance, `${id} starts too far away`);
  }

  const places = [lighthouse, ...[...things, ...players].map((each) => each.position)];
  check(new Set(places.map(tileOf)).size === places.length, "two things on one tile");
  check(new Set(things.map(({ id }) => id)).size === things.length, "two things with one id");
  const shards = things.filter(({ kind }) => kind === "shard").length;
  check(shards === shardsNeeded + CONFIG.extraShards, "wrong number of shards");
  check(things.length - shards === CONFIG.oilCans, "wrong number of oil cans");
  return problems;
}

describe("the island of a round", () => {
  it.each([2, 3, 4])(`can be won with %i players, for ${SEEDS} seeds`, (players) => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const problems = problemsOf(createGame(seed, IDS.slice(0, players)));
      expect(problems, `seed ${seed}`).toEqual([]);
    }
  });

  it("is the same for the same seed", () => {
    for (let seed = 0; seed < 20; seed++) {
      expect(createGame(seed, IDS)).toEqual(createGame(seed, IDS));
    }
  });

  it("is another one for every other seed", () => {
    const seeds = Array.from({ length: 50 }, (_, seed) => createGame(seed, IDS));
    expect(new Set(seeds.map(({ island }) => island.ground.join("\n"))).size).toBe(50);
    expect(new Set(seeds.map(({ things }) => JSON.stringify(things))).size).toBe(50);
  });
});

describe("createIsland", () => {
  // The worst luck there is. A function that tries again until the map is good never ends here.
  it.each([0, 0.25, 0.5, 0.75, 1 - 2 ** -32])("is good when every random number is %d", (value) => {
    const island = createIsland(() => value);
    const found = reachable(island.ground, island.lighthouse);
    expect(found.size).toBe(count(island.ground, "."));
    const places = placeThings(island, 13, () => value).map(({ position }) => tileOf(position));
    expect(new Set(places).size).toBe(13 + CONFIG.oilCans);
    for (const place of places) expect(found).toContain(place);
  });

  it("makes about as many rocks as the config says", () => {
    const { ground } = createIsland(createRandom(1));
    const rocks = count(ground, "#");
    expect(rocks / (rocks + count(ground, "."))).toBeCloseTo(CONFIG.rockShare, 1);
  });
});

describe("placeThings", () => {
  it("refuses when there is no free place left", () => {
    const island = { ground: ["~~~", "~.~", "~~~"], lighthouse: { x: 1.5, y: 1.5 } };
    expect(() => placeThings(island, 1, () => 0)).toThrow("no free place");
  });
});

describe("startPlace", () => {
  it("refuses a player who is one too many", () => {
    const island = createIsland(createRandom(1));
    expect(() => startPlace(island, CONFIG.maxPlayers)).toThrow("no start place");
  });
});

describe("reachable", () => {
  it("does not walk between two rocks that touch at a corner", () => {
    const ground = ["~~~~", "~.#~", "~#.~", "~~~~"];
    expect([...reachable(ground, { x: 1.5, y: 1.5 })]).toEqual([101]);
  });
});
