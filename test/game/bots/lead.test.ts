import { describe, expect, it } from "vitest";
import { CONFIG } from "../../../src/game/config.ts";
import { createGame } from "../../../src/game/state.ts";
import {
  can,
  distance,
  FULL,
  gameOf,
  inputOf,
  play,
  playerOf,
  right,
  STILL,
  shard,
} from "./field.ts";

const IDS = ["a", "b", "c", "d"];

describe("a bot with the lantern", () => {
  it("leads to the nearest shard", () => {
    const game = gameOf({ a: {} }, [shard("far", right(-12)), shard("near", right(10))]);
    expect(inputOf(game, "lamp").move.x).toBeGreaterThan(0);
  });

  it("leads back when every gatherer has a shard", () => {
    const game = gameOf({ a: { carries: "shard" } }, [shard("s", right(3))]);
    game.island.lighthouse = right(-15);
    expect(inputOf(game, "lamp").move.x).toBeLessThan(0);
  });

  it("goes on to a near shard while somebody has empty hands", () => {
    const game = gameOf({ a: { carries: "shard" }, b: {} }, [shard("s", right(3))]);
    game.island.lighthouse = right(-15);
    expect(inputOf(game, "lamp").move.x).toBeGreaterThan(0);
  });

  it("waits for a gatherer who is behind in the dark", () => {
    const game = gameOf({ a: { position: right(-FULL - 1) } }, [shard("s", right(10))]);
    expect(inputOf(game, "lamp")).toEqual(STILL);
    playerOf(game, "a").position = right(-FULL + 1);
    expect(inputOf(game, "lamp").move.x).toBeGreaterThan(0);
  });

  it("goes to a frozen gatherer and thaws them", () => {
    const a = { position: right(-12), frozen: true, warmth: 0 };
    const game = gameOf({ a, b: {} }, [shard("s", right(10))]);
    const end = play(game, ["lamp"], 10, (now) => !playerOf(now, "a").frozen);
    expect(playerOf(end, "a").frozen).toBe(false);
  });

  it("comes to meet a gatherer with oil", () => {
    const game = gameOf({ a: { position: right(-5), carries: "oil" } }, [shard("s", right(10))]);
    expect(inputOf(game, "lamp").move.x).toBeLessThan(0);
  });

  it("leads to a can when the oil is low", () => {
    const game = gameOf({ a: {} }, [shard("s", right(3)), can("c", right(-10))]);
    expect(inputOf(game, "lamp").move.x).toBeGreaterThan(0);
    game.oil = CONFIG.bots.lowOil;
    expect(inputOf(game, "lamp").move.x).toBeLessThan(0);
  });
});

describe("a team of bots", () => {
  it.each([2, 3, 4])("wins a whole round with %i players", (players) => {
    for (let seed = 0; seed < 5; seed++) {
      const ids = IDS.slice(0, players);
      // Ten steps in a second instead of thirty, because a whole round is long for a test.
      const end = play(
        createGame(seed, ids),
        ids,
        CONFIG.roundSeconds,
        ({ result }) => result !== null,
        0.1,
      );
      expect(end.result, `seed ${seed}`).toEqual({ won: true, reason: "shards" });
    }
  });

  it("keeps everybody near the light", () => {
    const start = createGame(1, IDS);
    const carrier = start.players.find(({ carries }) => carries === "lantern");
    const end = play(start, IDS, 5);
    const light = playerOf(end, carrier?.id ?? "").position;
    for (const { position } of end.players)
      expect(distance(position, light)).toBeLessThan(2 * FULL);
  });
});
