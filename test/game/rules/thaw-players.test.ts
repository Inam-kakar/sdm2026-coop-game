import { describe, expect, it } from "vitest";
import { CONFIG } from "../../../src/game/config.ts";
import { createGame, type Game, type Player } from "../../../src/game/state.ts";
import { type Input, step } from "../../../src/game/step.ts";

const NOBODY = new Map<string, Input>();
const { reach: REACH, thawSeconds: THAW, thawedWarmth: WARMTH } = CONFIG;
const FIELD = Array.from({ length: 20 }, () => ".".repeat(20));

/** Player a has the lantern, b is frozen at 10, 10 and c is far away and can walk. */
function gameWith(distance: number): Game {
  const game = createGame(1, ["a", "b", "c"]);
  game.island = { ground: FIELD, lighthouse: { x: 100.5, y: 100.5 } };
  const places = { a: { x: 10 + distance, y: 10 }, b: { x: 10, y: 10 }, c: { x: 2, y: 2 } };
  for (const player of game.players) {
    player.carries = player.id === "a" ? "lantern" : null;
    player.position = places[player.id as keyof typeof places];
  }
  const b = playerOf(game, "b");
  b.frozen = true;
  b.warmth = 0;
  return game;
}

function playerOf(game: Game, id: string): Player {
  const player = game.players.find((each) => each.id === id);
  if (!player) throw new Error(`There is no player ${id}`);
  return player;
}

/** The game with the carrier at another distance from the frozen player. */
function carrierAt(game: Game, distance: number): Game {
  const next = structuredClone(game);
  playerOf(next, "a").position = { x: 10 + distance, y: 10 };
  return next;
}

describe("thawPlayers", () => {
  it("thaws a frozen gatherer after the time of the config and not before", () => {
    const early = step(gameWith(REACH / 2), NOBODY, THAW / 2);
    expect(playerOf(early, "b").frozen).toBe(true);
    expect(playerOf(step(early, NOBODY, THAW / 4), "b").frozen).toBe(true);
    expect(playerOf(step(early, NOBODY, THAW / 2), "b").frozen).toBe(false);
  });

  it("leaves some warmth to move on, but not all of it", () => {
    expect(playerOf(step(gameWith(REACH / 2), NOBODY, THAW), "b").warmth).toBe(WARMTH);
    expect(WARMTH).toBeGreaterThan(0);
    expect(WARMTH).toBeLessThan(CONFIG.warmthSeconds);
  });

  it("works only within reach", () => {
    expect(playerOf(step(gameWith(REACH - 0.001), NOBODY, THAW), "b").frozen).toBe(false);
    expect(playerOf(step(gameWith(REACH + 0.001), NOBODY, THAW), "b").frozen).toBe(true);
  });

  it("starts again when the carrier walks away early", () => {
    const almost = step(gameWith(REACH / 2), NOBODY, THAW * 0.9);
    const left = step(carrierAt(almost, REACH * 2), NOBODY, 0.1);
    const back = step(carrierAt(left, REACH / 2), NOBODY, THAW * 0.9);
    expect(playerOf(back, "b").frozen).toBe(true);
    expect(playerOf(step(back, NOBODY, THAW * 0.1 + 0.001), "b").frozen).toBe(false);
  });

  it("starts again when the same gatherer freezes a second time", () => {
    const thawed = step(gameWith(REACH / 2), NOBODY, THAW);
    playerOf(thawed, "b").frozen = true;
    expect(playerOf(step(thawed, NOBODY, THAW / 2), "b").frozen).toBe(true);
  });

  it("needs the lantern, so another gatherer can't thaw anybody", () => {
    const game = gameWith(REACH * 2);
    playerOf(game, "c").position = { x: 10, y: 10 };
    expect(playerOf(step(game, NOBODY, THAW), "b").frozen).toBe(true);
  });

  it("needs a carrier who is not frozen", () => {
    const game = gameWith(REACH / 2);
    playerOf(game, "a").frozen = true;
    const after = step(game, NOBODY, THAW);
    expect(after.players.map(({ frozen }) => frozen)).toEqual([true, true, false]);
  });

  it("does not touch the warmth of somebody who is not frozen", () => {
    const game = gameWith(REACH / 2);
    playerOf(game, "b").frozen = false;
    playerOf(game, "b").warmth = CONFIG.warmthSeconds;
    expect(playerOf(step(game, NOBODY, THAW), "b").warmth).toBe(CONFIG.warmthSeconds);
  });
});
