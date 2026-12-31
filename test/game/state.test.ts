import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/game/config.ts";
import { createGame } from "../../src/game/state.ts";

const carrierOf = (seed: number) =>
  createGame(seed, ["a", "b", "c", "d"]).players.findIndex((each) => each.carries === "lantern");

describe("createGame", () => {
  it("starts with full time, oil and warmth", () => {
    const game = createGame(1, ["a", "b"]);
    expect(game.timeLeft).toBe(CONFIG.roundSeconds);
    expect(game.oil).toBe(CONFIG.oilSeconds);
    expect(game.shardsDelivered).toBe(0);
    for (const player of game.players) {
      expect(player).toMatchObject({ warmth: CONFIG.warmthSeconds, frozen: false });
    }
  });

  it.each([
    [["a", "b"], CONFIG.shardsToWin[2]],
    [["a", "b", "c"], CONFIG.shardsToWin[3]],
    [["a", "b", "c", "d"], CONFIG.shardsToWin[4]],
  ])("%j need %i shards", (ids, shards) => {
    expect(createGame(1, ids).shardsNeeded).toBe(shards);
  });

  it("gives the lantern to exactly one player, and the seed decides who", () => {
    const carriers = new Set<number>();
    for (let seed = 0; seed < 50; seed++) {
      const { players } = createGame(seed, ["a", "b", "c", "d"]);
      expect(players.filter((each) => each.carries === "lantern")).toHaveLength(1);
      expect(players.filter((each) => each.carries === null)).toHaveLength(3);
      expect(carrierOf(seed)).toBe(carrierOf(seed));
      carriers.add(carrierOf(seed));
    }
    expect([...carriers].sort()).toEqual([0, 1, 2, 3]);
  });

  it.each([[[]], [["a"]], [["a", "b", "c", "d", "e"]]])("refuses the players %j", (ids) => {
    expect(() => createGame(1, ids)).toThrow("2 to 4 players");
  });

  it("refuses two players with the same id", () => {
    expect(() => createGame(1, ["a", "a"])).toThrow("same id");
  });
});
