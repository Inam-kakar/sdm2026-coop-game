import { describe, expect, it } from "vitest";
import { CONFIG } from "../../../src/game/config.ts";
import { createGame, type Game, type Item, type Player } from "../../../src/game/state.ts";
import { type Input, step } from "../../../src/game/step.ts";

const TICK = 1 / 30;
const NOBODY = new Map<string, Input>();
const LIGHTHOUSE = { x: 20.5, y: 20.5 };
const FIELD = Array.from({ length: 40 }, () => ".".repeat(40));

/**
 * Player a stands to the right of the lighthouse. The others are far away, and the last one has the
 * lantern.
 */
function gameWith(carries: Item | null, right: number, ids = ["a", "b"]): Game {
  const game = createGame(1, ids);
  game.island = { ground: FIELD, lighthouse: LIGHTHOUSE };
  game.things = [];
  for (const [index, player] of game.players.entries()) {
    player.position = { x: 2, y: 2 };
    player.carries = index === ids.length - 1 ? "lantern" : null;
  }
  const player = first(game);
  player.position = { x: LIGHTHOUSE.x + right, y: LIGHTHOUSE.y };
  player.carries = carries;
  return game;
}

function first(game: Game): Player {
  const player = game.players[0];
  if (!player) throw new Error("The game has no players");
  return player;
}

const wait = (game: Game) => step(game, NOBODY, TICK);

describe("a shard at the lighthouse", () => {
  it("counts once and leaves the hands empty", () => {
    const after = wait(gameWith("shard", 1));
    expect(after.shardsDelivered).toBe(1);
    expect(first(after).carries).toBeNull();
    expect(after.things).toEqual([]);
    expect(wait(after).shardsDelivered).toBe(1);
  });

  it("counts from as far as the config says and no further", () => {
    expect(wait(gameWith("shard", CONFIG.reach)).shardsDelivered).toBe(1);
    const missed = wait(gameWith("shard", CONFIG.reach + 0.01));
    expect(missed.shardsDelivered).toBe(0);
    expect(first(missed).carries).toBe("shard");
  });

  it("counts for a player who walks into the lighthouse from any side", () => {
    for (const x of [-1, 0, 1]) {
      for (const y of [-1, 0, 1]) {
        if (x === 0 && y === 0) continue;
        const game = gameWith("shard", 0);
        first(game).position = { x: LIGHTHOUSE.x + 4 * x, y: LIGHTHOUSE.y + 4 * y };
        const input = { move: { x: -x, y: -y }, act: false };
        const after = step(game, new Map([["a", input]]), 4);
        expect(after.shardsDelivered, `from ${x}, ${y}`).toBe(1);
      }
    }
  });

  it("two players can deliver in the same step", () => {
    const game = gameWith("shard", 1, ["a", "b", "c"]);
    for (const player of game.players) {
      if (player.id !== "b") continue;
      player.position = { ...first(game).position };
      player.carries = "shard";
    }
    expect(wait(game).shardsDelivered).toBe(2);
  });

  it("does not count from a frozen player", () => {
    const game = gameWith("shard", 1);
    first(game).frozen = true;
    expect(wait(game).shardsDelivered).toBe(0);
  });
});

it.each(["oil", "lantern", null] as const)("bringing %s there does nothing", (item) => {
  const after = wait(gameWith(item, 1));
  expect(after.shardsDelivered).toBe(0);
  expect(first(after).carries).toBe(item);
});

it.each([
  [["a", "b"], CONFIG.shardsToWin[2]],
  [["a", "b", "c"], CONFIG.shardsToWin[3]],
  [["a", "b", "c", "d"], CONFIG.shardsToWin[4]],
])("the team %j has all its shards after %i deliveries", (ids, shards) => {
  let game = gameWith(null, 1, ids);
  expect(game.shardsNeeded).toBe(shards);
  for (let count = 0; count < shards; count++) {
    expect(game.shardsDelivered).toBeLessThan(game.shardsNeeded);
    first(game).carries = "shard";
    game = wait(game);
  }
  expect(game.shardsDelivered).toBe(game.shardsNeeded);
});
