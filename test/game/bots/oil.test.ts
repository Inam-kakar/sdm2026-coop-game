import { describe, expect, it } from "vitest";
import { CONFIG } from "../../../src/game/config.ts";
import { createGame, type Game } from "../../../src/game/state.ts";
import { can, gameOf, inputOf, play, right, shard } from "./field.ts";

const LOW = CONFIG.bots.lowOil;
const URGENT = CONFIG.bots.urgentOil;

/** The same game with this much oil in the lantern. */
const withOil = (game: Game, oil: number): Game => ({ ...game, oil });

describe("a bot and the oil", () => {
  it("fetches a can when the oil is low, and not before", () => {
    const game = gameOf({ a: {} }, [can("c", right(3)), shard("s", right(-3))]);
    expect(inputOf(withOil(game, LOW), "a").move.x).toBeGreaterThan(0);
    expect(inputOf(withOil(game, LOW + 1), "a").move.x).toBeLessThan(0);
  });

  it("brings the can to the carrier", () => {
    const game = withOil(gameOf({ a: {} }, [can("c", right(3))]), LOW);
    const end = play(game, ["a"], 5, ({ oil }) => oil > LOW);
    expect(end.oil).toBeGreaterThan(CONFIG.oilSeconds - 1);
  });

  it("goes alone, and the others gather shards", () => {
    const things = [can("c1", right(3)), can("c2", right(4)), shard("s", right(-3))];
    const game = withOil(gameOf({ a: { position: right(0.5) }, b: {} }, things), LOW);
    expect(inputOf(game, "a").move.x).toBeGreaterThan(0);
    expect(inputOf(game, "b").move.x).toBeLessThan(0);
  });

  it("leaves it to somebody who already carries a can", () => {
    const things = [can("c", right(3)), shard("s", right(-3))];
    const game = withOil(gameOf({ a: {}, b: { carries: "oil" } }, things), LOW);
    expect(inputOf(game, "a").move.x).toBeLessThan(0);
  });

  it("drops its shard for oil only when the light is almost out", () => {
    const game = gameOf({ a: { carries: "shard" } }, [can("c", right(1.7))]);
    expect(inputOf(withOil(game, URGENT), "a").act).toBe(true);
    expect(inputOf(withOil(game, URGENT + 1), "a").act).toBe(false);
  });

  it("keeps the light burning on a real island that starts with low oil", () => {
    for (let seed = 0; seed < 8; seed++) {
      const game = createGame(seed, ["a", "b", "c"]);
      game.oil = LOW;
      const carrier = game.players.find(({ carries }) => carries === "lantern");
      const oilCan = game.things.find(({ kind }) => kind === "oil");
      if (!carrier || !oilCan) throw new Error("There is no carrier or no can");
      // The person with the lantern stands near a can, as a person who sees the light shrink would.
      const { x, y } = oilCan.position;
      for (const player of game.players) player.position = { x, y };
      const bots = game.players.filter((each) => each !== carrier).map(({ id }) => id);
      // Longer than the oil at the start lasts.
      const end = play(game, bots, LOW + 5, ({ oil }) => oil === 0);
      expect(end.oil, `seed ${seed}`).toBeGreaterThan(0);
    }
  });
});
