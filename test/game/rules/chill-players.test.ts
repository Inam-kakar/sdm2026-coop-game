import { describe, expect, it } from "vitest";
import { CONFIG } from "../../../src/game/config.ts";
import { lightRadius } from "../../../src/game/light.ts";
import { createGame, type Game, type Item, type Player } from "../../../src/game/state.ts";
import { type Input, step } from "../../../src/game/step.ts";

const NOBODY = new Map<string, Input>();
const { warmthSeconds: WARMTH, warmingSpeed: WARMING } = CONFIG;
const FIELD = Array.from({ length: 40 }, () => ".".repeat(40));

/** Player a has the lantern, b stands at some distance and c is always next to a in the light. */
function gameWith(distance: number, carries: Item | null = null): Game {
  const game = createGame(1, ["a", "b", "c"]);
  game.island = { ground: FIELD, lighthouse: { x: 100.5, y: 100.5 } };
  game.things = [];
  for (const player of game.players) {
    player.carries = player.id === "a" ? "lantern" : null;
    player.position = { x: 10, y: 10 };
  }
  const b = playerOf(game, "b");
  b.position = { x: 10 + distance, y: 10 };
  b.carries = carries;
  return game;
}

function playerOf(game: Game, id: string): Player {
  const player = game.players.find((each) => each.id === id);
  if (!player) throw new Error(`There is no player ${id}`);
  return player;
}

const DARK = CONFIG.lightRadius.full + 5;

describe("in the dark", () => {
  it("warmth runs out in the time of the config, and then the gatherer freezes", () => {
    const early = step(gameWith(DARK), NOBODY, WARMTH - 0.5);
    expect(playerOf(early, "b")).toMatchObject({ warmth: 0.5, frozen: false });
    expect(playerOf(step(early, NOBODY, 0.5), "b")).toMatchObject({ warmth: 0, frozen: true });
  });

  it("warmth never goes below zero, also in a long step", () => {
    expect(playerOf(step(gameWith(DARK), NOBODY, WARMTH * 2), "b").warmth).toBe(0);
  });

  it("the carrier never gets cold, and a gatherer in the light doesn't either", () => {
    const after = step(gameWith(DARK), NOBODY, WARMTH * 2);
    for (const id of ["a", "c"]) {
      expect(playerOf(after, id)).toMatchObject({ warmth: WARMTH, frozen: false });
    }
  });
});

describe("in the light", () => {
  it("warmth comes back, but never above full", () => {
    const game = gameWith(0);
    playerOf(game, "b").warmth = WARMTH / 2;
    const time = WARMTH / 4 / WARMING;
    expect(playerOf(step(game, NOBODY, time), "b").warmth).toBeCloseTo(WARMTH * 0.75);
    expect(playerOf(step(game, NOBODY, WARMTH), "b").warmth).toBe(WARMTH);
  });

  it("a frozen gatherer does not get warm alone, only the carrier next to them helps", () => {
    const game = gameWith((CONFIG.reach + lightRadius(CONFIG.oilSeconds)) / 2);
    Object.assign(playerOf(game, "b"), { frozen: true, warmth: 0 });
    expect(playerOf(step(game, NOBODY, 1), "b")).toMatchObject({ frozen: true, warmth: 0 });
  });
});

describe("at the edge of the light", () => {
  /** A short step, so the oil that burns in it hardly makes the circle smaller. */
  const TICK = 1 / 30;

  it.each([CONFIG.oilSeconds, CONFIG.oilSeconds / 2, TICK])("with %d seconds of oil", (oil) => {
    const warmthAt = (distance: number) => {
      const game = { ...gameWith(distance), oil };
      playerOf(game, "b").warmth = WARMTH / 2;
      return playerOf(step(game, NOBODY, TICK), "b").warmth;
    };
    const radius = lightRadius(oil - TICK);
    expect(warmthAt(radius - 0.001)).toBeGreaterThan(WARMTH / 2);
    expect(warmthAt(radius + 0.001)).toBeLessThan(WARMTH / 2);
  });
});

describe("what a freezing gatherer carries", () => {
  it.each(["shard", "oil"] as const)("a %s falls to the ground where they stand", (kind) => {
    const after = step(gameWith(DARK, kind), NOBODY, WARMTH);
    expect(playerOf(after, "b")).toMatchObject({ frozen: true, carries: null });
    expect(after.things).toMatchObject([{ kind, position: { x: 10 + DARK, y: 10 } }]);
  });

  it("stays in the hands until then", () => {
    const after = step(gameWith(DARK, "shard"), NOBODY, WARMTH - 0.5);
    expect(playerOf(after, "b").carries).toBe("shard");
    expect(after.things).toEqual([]);
  });

  it("is nothing when the hands are empty", () => {
    expect(step(gameWith(DARK), NOBODY, WARMTH).things).toEqual([]);
  });
});
