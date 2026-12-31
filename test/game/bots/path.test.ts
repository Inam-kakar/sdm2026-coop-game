import { describe, expect, it } from "vitest";
import { findPath, type Walk, walkTo } from "../../../src/game/bots/path.ts";
import { CONFIG } from "../../../src/game/config.ts";
import { type Island, isSolid } from "../../../src/game/island.ts";
import { movePlayers } from "../../../src/game/rules/move-players.ts";
import { createGame, type Game, type Vector } from "../../../src/game/state.ts";

/** The time of one step on the server. */
const TICK = 1 / 30;
const SEEDS = 60;

const distance = (a: Vector, b: Vector) => Math.hypot(a.x - b.x, a.y - b.y);

/** A small map. The lighthouse is far away in the water, unless a test needs it. */
const islandOf = (ground: string[], lighthouse = { x: 40.5, y: 40.5 }): Island => ({
  ground,
  lighthouse,
});

function lengthOf(start: Vector, path: Vector[]): number {
  const places = [start, ...path];
  return path.reduce((sum, place, index) => sum + distance(places[index] ?? place, place), 0);
}

/** Player a walks with the real rule for walking. Returns where it is after some seconds. */
function send(game: Game, goal: Vector, seconds: number): Vector {
  let walk: Walk | null = null;
  for (let count = 0; count < seconds / TICK; count++) {
    const result = walkTo(game.island, placeOf(game), goal, walk);
    walk = result.walk;
    // Only this rule, because a whole step copies the game and that takes most of the time.
    movePlayers(game, new Map([["a", { move: result.move, act: false }]]), TICK);
  }
  return placeOf(game);
}

function placeOf({ players }: Game): Vector {
  const [player] = players;
  if (!player) throw new Error("There is no player");
  return player.position;
}

const WALL = ["~~~~~~~", "~.....~", "~.###.~", "~..#..~", "~~~~~~~"];

describe("findPath", () => {
  it("goes straight over free ground and ends exactly at the goal", () => {
    const path = findPath(islandOf(["......"]), { x: 0.5, y: 0.5 }, { x: 3.2, y: 0.7 });
    expect(path).toEqual([
      { x: 1.5, y: 0.5 },
      { x: 2.5, y: 0.5 },
      { x: 3.2, y: 0.7 },
    ]);
  });

  it("takes a diagonal over free ground", () => {
    const start = { x: 0.5, y: 0.5 };
    const path = findPath(islandOf(["...", "...", "..."]), start, { x: 2.5, y: 2.5 });
    expect(path).toHaveLength(2);
  });

  it("goes around rocks", () => {
    const island = islandOf(WALL);
    const start = { x: 2.5, y: 3.5 };
    const path = findPath(island, start, { x: 4.5, y: 3.5 }) ?? [];
    expect(path).toHaveLength(10);
    for (const place of path) {
      expect(isSolid(island, { x: Math.floor(place.x), y: Math.floor(place.y) })).toBe(false);
    }
  });

  it("does not go through a corner where two rocks touch", () => {
    const island = islandOf(["~~~~", "~.#~", "~#.~", "~~~~"]);
    expect(findPath(island, { x: 1.5, y: 1.5 }, { x: 2.5, y: 2.5 })).toBeNull();
  });

  it("ends next to the lighthouse, because nobody can stand on it", () => {
    const island = islandOf(["....."], { x: 3.5, y: 0.5 });
    expect(findPath(island, { x: 0.5, y: 0.5 }, island.lighthouse)?.at(-1)).toEqual({
      x: 2.5,
      y: 0.5,
    });
  });

  it("finds nothing over water", () => {
    expect(findPath(islandOf([".~."]), { x: 0.5, y: 0.5 }, { x: 2.5, y: 0.5 })).toBeNull();
  });

  it("is empty at the goal", () => {
    const place = { x: 1.5, y: 1.5 };
    expect(lengthOf(place, findPath(islandOf(WALL), place, place) ?? [])).toBe(0);
  });
});

describe("walkTo", () => {
  const island = islandOf([".........."]);
  const start = { x: 5.5, y: 0.5 };

  it("stands still when there is no way", () => {
    const { move } = walkTo(islandOf([".~."]), { x: 0.5, y: 0.5 }, { x: 2.5, y: 0.5 }, null);
    expect(move).toEqual({ x: 0, y: 0 });
  });

  it("stands still at the goal", () => {
    expect(walkTo(island, start, start, null).move).toEqual({ x: 0, y: 0 });
  });

  it("keeps its way while the goal stays", () => {
    const goal = { x: 9.5, y: 0.5 };
    const { walk } = walkTo(island, start, goal, null);
    expect(walkTo(island, start, goal, walk).walk.path[0]).toBe(walk.path[0]);
  });

  it("finds a new way when the goal moves", () => {
    const right = walkTo(island, start, { x: 9.5, y: 0.5 }, null);
    expect(right.move.x).toBeGreaterThan(0);
    const left = walkTo(island, start, { x: 0.5, y: 0.5 }, right.walk);
    expect(left.move.x).toBeLessThan(0);
  });

  it("finds a new way when something moved the bot", () => {
    const goal = { x: 5.5, y: 0.5 };
    const { walk } = walkTo(island, { x: 0.5, y: 0.5 }, goal, null);
    expect(walkTo(island, { x: 9.5, y: 0.5 }, goal, walk).move.x).toBeLessThan(0);
  });
});

describe("a bot on a real island", () => {
  it(`arrives at a shard and back at the lighthouse, for ${SEEDS} seeds`, () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const game = createGame(seed, ["a", "b"]);
      const { lighthouse } = game.island;
      for (const goal of [game.things[0]?.position ?? lighthouse, lighthouse]) {
        const from = placeOf(game);
        const path = findPath(game.island, from, goal) ?? [];
        expect(path, `seed ${seed}`).not.toEqual([]);
        // A little more time than the way needs. A bot that is stuck does not make it.
        const seconds = (lengthOf(from, path) / CONFIG.walkSpeed) * 1.1 + 0.5;
        const missing = distance(send(game, goal, seconds), path.at(-1) ?? from);
        expect(missing, `seed ${seed}`).toBeLessThan(CONFIG.bodyRadius * 1.1);
      }
    }
  });

  // Counted in reads of the map and not in milliseconds, so a busy computer can't break the test.
  it("looks at each tile only a few times, and at none while it follows its way", () => {
    const game = createGame(1, ["a", "b"]);
    const { island, things } = game;
    const start = placeOf(game);
    const goal = things[0]?.position ?? island.lighthouse;
    let reads = 0;
    const counted: Island = {
      lighthouse: island.lighthouse,
      ground: new Proxy(island.ground, {
        get: (rows, key) => {
          reads++;
          return Reflect.get(rows, key);
        },
      }),
    };
    const { walk } = walkTo(counted, start, goal, null);
    expect(reads).toBeGreaterThan(0);
    expect(reads).toBeLessThan(CONFIG.mapSize ** 2 * 50);
    reads = 0;
    walkTo(counted, start, goal, walk);
    expect(reads).toBe(0);
  });
});
