import { describe, expect, it } from "vitest";
import { think } from "../../../src/game/bots/bot.ts";
import { CONFIG } from "../../../src/game/config.ts";
import type { Thing } from "../../../src/game/island.ts";
import { createGame, type Game } from "../../../src/game/state.ts";
import { distance, FULL, gameOf, inputOf, play, playerOf, right, STILL, shard } from "./field.ts";

describe("a bot that gathers", () => {
  it("picks up a shard near the light and brings it to the lighthouse", () => {
    const end = play(gameOf({ a: {} }, [shard("s", right(6))]), ["a"], 10);
    expect(end.things).toEqual([]);
    expect(end.shardsDelivered).toBe(1);
  });

  it("goes for another shard than the other bot", () => {
    const things = [shard("near", right(3)), shard("far", right(-5))];
    const game = gameOf({ a: { position: right(1) }, b: { position: right(0.5) } }, things);
    expect(inputOf(game, "a").move.x).toBeGreaterThan(0);
    expect(inputOf(game, "b").move.x).toBeLessThan(0);
  });

  it("stays in the light when the only shard is nearer to somebody else", () => {
    const game = gameOf({ a: {}, person: { position: right(2) } }, [shard("s", right(3))]);
    expect(inputOf(game, "a")).toEqual(STILL);
  });

  it("does not wait for a frozen player to take a shard", () => {
    const person = { position: right(2), frozen: true };
    const game = gameOf({ a: {}, person }, [shard("s", right(3))]);
    expect(inputOf(game, "a").move.x).toBeGreaterThan(0);
  });

  it("does not press the key while something else is nearer", () => {
    const can: Thing = { id: "can", kind: "oil", position: right(3) };
    const things = [can, shard("s", right(4))];
    expect(inputOf(gameOf({ a: { position: right(3.2) } }, things), "a").act).toBe(false);
    expect(inputOf(gameOf({ a: { position: right(3.8) } }, things), "a").act).toBe(true);
  });

  it("lets go of the key before it presses again", () => {
    const game = gameOf({ a: { position: right(3), acting: true } }, [shard("s", right(3))]);
    expect(inputOf(game, "a").act).toBe(false);
  });

  it("does not change the game", () => {
    const game = gameOf({ a: {} }, [shard("s", right(3))]);
    const before = structuredClone(game);
    think(game, "a", null);
    expect(game).toEqual(before);
  });
});

describe("a bot in the dark", () => {
  it("does not start a trip that is too long", () => {
    const tooFar = FULL + CONFIG.warmthSeconds * CONFIG.walkSpeed;
    expect(inputOf(gameOf({ a: {} }, [shard("s", right(tooFar))]), "a")).toEqual(STILL);
  });

  it("turns back to the light when it gets too cold", () => {
    const place = { position: right(FULL + 3) };
    const things = [shard("s", right(FULL + 5))];
    const warm = gameOf({ a: { ...place, warmth: CONFIG.warmthSeconds } }, things);
    expect(inputOf(warm, "a").move.x).toBeGreaterThan(0);
    const cold = gameOf({ a: { ...place, warmth: 2 } }, things);
    expect(inputOf(cold, "a").move.x).toBeLessThan(0);
  });

  it("does not carry a shard to a lighthouse that is too far away", () => {
    const game = gameOf({ a: { position: right(FULL + 1), carries: "shard" } }, []);
    game.island.lighthouse = right(CONFIG.mapSize / 2 - 1);
    expect(inputOf(game, "a").move.x).toBeLessThan(0);
  });

  it("never freezes on a real island while the lantern stands still", () => {
    for (let seed = 0; seed < 8; seed++) {
      const game = createGame(seed, ["a", "b", "c"]);
      const bots = game.players.filter(({ carries }) => carries !== "lantern").map(({ id }) => id);
      const isFrozen = ({ players }: Game) => players.some(({ frozen }) => frozen);
      expect(isFrozen(play(game, bots, 40, isFrozen)), `seed ${seed}`).toBe(false);
    }
  });
});

describe("a bot that froze", () => {
  it("makes no input while it is frozen", () => {
    const a = { position: right(3), frozen: true, warmth: 0 };
    expect(think(gameOf({ a }, [shard("s", right(3))]), "a", null)).toEqual({
      input: STILL,
      memory: null,
    });
  });

  it("warms up first after it was thawed, and then goes on", () => {
    const start = { position: right(FULL + 1), warmth: 2 };
    const game = gameOf({ a: start }, [shard("s", right(FULL + 4))]);
    expect(inputOf(game, "a").move.x).toBeLessThan(0);
    const end = play(game, ["a"], 20, ({ shardsDelivered }) => shardsDelivered > 0);
    expect(end.shardsDelivered).toBe(1);
    expect(distance(playerOf(end, "a").position, end.island.lighthouse)).toBeLessThan(FULL);
  });
});
