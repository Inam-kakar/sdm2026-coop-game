import { describe, expect, it } from "vitest";
import { CONFIG } from "../../../src/game/config.ts";
import { createRandom } from "../../../src/game/random.ts";
import { createGame, type Game, type Vector } from "../../../src/game/state.ts";
import { type Input, step } from "../../../src/game/step.ts";

const { bodyRadius: RADIUS, walkSpeed: SPEED } = CONFIG;
/** The time of one step on the server. */
const TICK = 1 / 30;

const go = (x: number, y: number): Input => ({ move: { x, y }, act: false });
const RIGHT = go(1, 0);
const DOWN = go(0, 1);
const DOWN_RIGHT = go(1, 1);
const EVERY_WAY = [RIGHT, DOWN, go(-1, 0), go(0, -1), DOWN_RIGHT, go(-1, 1), go(1, -1), go(-1, -1)];

const distance = (a: Vector, b: Vector) => Math.hypot(a.x - b.x, a.y - b.y);

/** A small map with player a at one place. The lighthouse is far away in the water. */
function gameOn(ground: string[], position: Vector): Game {
  const game = createGame(1, ["a", "b"]);
  game.island = { ground, lighthouse: { x: 100.5, y: 100.5 } };
  for (const player of game.players) player.position = { ...position };
  return game;
}

function placeOf(game: Game, id = "a"): Vector {
  const player = game.players.find((each) => each.id === id);
  if (!player) throw new Error(`There is no player ${id}`);
  return player.position;
}

/** Player a holds the same keys for some steps. */
function walk(game: Game, input: Input, seconds: number, steps = 1): Game {
  let next = game;
  for (let count = 0; count < steps; count++) next = step(next, new Map([["a", input]]), seconds);
  return next;
}

/** How far the body is from the nearest tile that is not free ground. Looks two tiles far. */
function room({ island }: Game, body: Vector): number {
  const { ground, lighthouse } = island;
  const isFree = (x: number, y: number) =>
    ground[y]?.[x] === "." && !(x === Math.floor(lighthouse.x) && y === Math.floor(lighthouse.y));
  let nearest = Number.POSITIVE_INFINITY;
  for (let y = Math.floor(body.y) - 2; y <= Math.floor(body.y) + 2; y++) {
    for (let x = Math.floor(body.x) - 2; x <= Math.floor(body.x) + 2; x++) {
      if (isFree(x, y)) continue;
      const sideways = Math.max(x - body.x, 0, body.x - x - 1);
      const upright = Math.max(y - body.y, 0, body.y - y - 1);
      nearest = Math.min(nearest, Math.hypot(sideways, upright));
    }
  }
  return nearest;
}

const FIELD = Array.from({ length: 20 }, () => ".".repeat(20));

describe("on free ground", () => {
  const start = { x: 10, y: 10 };

  it("a player walks with the speed of the config", () => {
    expect(placeOf(walk(gameOn(FIELD, start), RIGHT, 0.5)).x).toBeCloseTo(10 + SPEED / 2);
    expect(placeOf(walk(gameOn(FIELD, start), RIGHT, 0.5)).y).toBe(10);
  });

  it("every direction is equally fast, also a diagonal and a very long input", () => {
    for (const input of [...EVERY_WAY, go(0.001, 0), go(999, 999)]) {
      const end = placeOf(walk(gameOn(FIELD, start), input, 0.5));
      expect(distance(start, end)).toBeCloseTo(SPEED / 2);
    }
  });

  it("one long step is the same as many short ones", () => {
    const long = placeOf(walk(gameOn(FIELD, start), go(2, 1), 1));
    const short = placeOf(walk(gameOn(FIELD, start), go(2, 1), TICK, 30));
    expect(distance(long, short)).toBeCloseTo(0);
  });

  it("nobody moves without time, without keys or with keys that make no sense", () => {
    const game = gameOn(FIELD, start);
    expect(placeOf(walk(game, RIGHT, 0))).toEqual(start);
    expect(placeOf(step(game, new Map(), 1))).toEqual(start);
    expect(placeOf(walk(game, go(0, 0), 1))).toEqual(start);
    expect(placeOf(walk(game, go(Number.NaN, 1), 1))).toEqual(start);
  });

  it("a frozen player stays, and the others still walk", () => {
    const game = gameOn(FIELD, start);
    for (const player of game.players) player.frozen = player.id === "a";
    const after = step(
      game,
      new Map([
        ["a", RIGHT],
        ["b", RIGHT],
      ]),
      0.5,
    );
    expect(placeOf(after, "a")).toEqual(start);
    expect(placeOf(after, "b").x).toBeCloseTo(10 + SPEED / 2);
  });

  it("players walk through each other", () => {
    const game = gameOn(FIELD, start);
    for (const player of game.players) if (player.id === "b") player.position.x = 11;
    const after = walk(game, RIGHT, 0.5);
    expect(placeOf(after, "a").x).toBeCloseTo(10 + SPEED / 2);
    expect(placeOf(after, "b")).toEqual({ x: 11, y: 10 });
  });
});

describe("at a wall", () => {
  const walls = { rock: "#", water: "~" };

  it.each(Object.entries(walls))(
    "a player stops at %s, however long the step is",
    (_name, sign) => {
      const ground = FIELD.map((row) => `${row.slice(0, 12)}${sign}${row.slice(13)}`);
      for (const seconds of [TICK, 0.1, 1, 3, 1000, Number.MAX_VALUE]) {
        const steps = Math.ceil(3 / seconds);
        const end = placeOf(walk(gameOn(ground, { x: 10.5, y: 10.5 }), RIGHT, seconds, steps));
        expect(end.x).toBeCloseTo(12 - RADIUS);
        expect(end.y).toBeCloseTo(10.5);
      }
    },
  );

  it("a player can't leave the map", () => {
    const end = placeOf(walk(gameOn(FIELD, { x: 10, y: 10 }), DOWN_RIGHT, 100));
    expect(end.x).toBeCloseTo(20 - RADIUS);
    expect(end.y).toBeCloseTo(20 - RADIUS);
  });

  it("a player stops at the lighthouse", () => {
    const game = gameOn(FIELD, { x: 10.5, y: 10.5 });
    game.island.lighthouse = { x: 12.5, y: 10.5 };
    expect(placeOf(walk(game, RIGHT, 10)).x).toBeCloseTo(12 - RADIUS);
  });

  it("a player slides along it, with the part of the speed that does not go into the wall", () => {
    const ground = FIELD.map((row, y) => (y === 11 ? "#".repeat(20) : row));
    let game = gameOn(ground, { x: 2, y: 11 - RADIUS });
    const speed = SPEED * Math.SQRT1_2;
    // Every single step has the same length, so nobody bumps where two tiles meet.
    for (let count = 0; count < 90; count++) {
      const before = placeOf(game);
      game = walk(game, DOWN_RIGHT, TICK);
      expect(placeOf(game).x - before.x).toBeCloseTo(speed * TICK);
      expect(placeOf(game).y).toBeCloseTo(11 - RADIUS);
    }
  });
});

describe("around corners", () => {
  it("a player who hits a corner with the side of the body slides past it", () => {
    const ground = FIELD.map((row, y) => (y === 10 ? `${row.slice(0, 12)}#${row.slice(13)}` : row));
    // The middle of the body is just above the rock.
    const end = placeOf(walk(gameOn(ground, { x: 10, y: 9.9 }), RIGHT, TICK, 45));
    expect(end.x).toBeGreaterThan(13 + RADIUS);
    expect(end.y).toBeCloseTo(10 - RADIUS);
  });

  it("a player gets into a gap of one tile without aiming well", () => {
    const ground = FIELD.map((row, y) => (y === 10 ? row : `${row.slice(0, 12)}#${row.slice(13)}`));
    for (const y of [10.1, 10.3, 10.5, 10.7, 10.9]) {
      const end = placeOf(walk(gameOn(ground, { x: 10, y }), RIGHT, TICK, 60));
      expect(end.x).toBeGreaterThan(13 + RADIUS);
    }
  });

  it("nobody fits between two rocks that touch at a corner, and everybody gets out again", () => {
    const ground = FIELD.map((row, y) => {
      if (y === 10) return `${row.slice(0, 11)}#${row.slice(12)}`;
      return y === 11 ? `${row.slice(0, 10)}#${row.slice(11)}` : row;
    });
    const stuck = walk(gameOn(ground, { x: 10.5, y: 10.5 }), DOWN_RIGHT, 5);
    expect(placeOf(stuck).x).toBeCloseTo(11 - RADIUS);
    expect(placeOf(stuck).y).toBeCloseTo(11 - RADIUS);
    expect(placeOf(walk(stuck, go(-1, 0), 0.5)).x).toBeCloseTo(11 - RADIUS - SPEED / 2);
  });
});

describe("on real islands", () => {
  const ISLANDS = 20;
  const TURNS = 40;
  const IDS = ["a", "b", "c", "d"];

  it("nobody is ever in a rock or in the water, and nobody gets stuck", () => {
    for (let seed = 0; seed < ISLANDS; seed++) {
      const random = createRandom(seed);
      const anyWay = () => {
        const angle = random() * 2 * Math.PI;
        return go(Math.cos(angle), Math.sin(angle));
      };
      let game = createGame(seed, IDS);
      // One number for each island, because one expect for each step is slow.
      let leastRoom = Number.POSITIVE_INFINITY;
      for (let turn = 0; turn < TURNS; turn++) {
        // Everybody holds one direction for a while. Some steps are much longer than on the server.
        const inputs = new Map(IDS.map((id) => [id, anyWay()]));
        const seconds = random() < 0.8 ? TICK : random() * 3;
        for (let count = 0; count < 5; count++) {
          // This test is about walking, so nobody may freeze in the dark.
          for (const player of game.players) player.warmth = CONFIG.warmthSeconds;
          game = step(game, inputs, seconds);
          const rooms = game.players.map(({ position }) => room(game, position));
          leastRoom = Math.min(leastRoom, ...rooms);
        }
      }
      // A body that touches a rock can be a rounding error too near.
      expect(leastRoom, `seed ${seed}`).toBeGreaterThan(RADIUS - 1e-9);

      for (const { id, position } of game.players) {
        const ends = EVERY_WAY.map((way) => placeOf(step(game, new Map([[id, way]]), TICK), id));
        const farthest = Math.max(...ends.map((end) => distance(position, end)));
        expect(farthest, `seed ${seed}, player ${id}`).toBeGreaterThan((SPEED * TICK) / 2);
      }
    }
  });
});
