import { describe, expect, it } from "vitest";
import { dropItem } from "../../../src/game/carry.ts";
import { CONFIG } from "../../../src/game/config.ts";
import type { Thing } from "../../../src/game/island.ts";
import { createGame, type Game, type Item, type Player } from "../../../src/game/state.ts";
import { type Input, step } from "../../../src/game/step.ts";

const { reach: REACH } = CONFIG;
const TICK = 1 / 30;
const PRESS: Input = { move: { x: 0, y: 0 }, act: true };
const FIELD = Array.from({ length: 40 }, () => ".".repeat(40));

/** Far from everything, so no other rule takes the things away. */
const PLACE = { x: 20, y: 20 };

/** A thing to the right of the players. */
const thing = (id: string, kind: Thing["kind"], right: number): Thing => ({
  id,
  kind,
  position: { x: PLACE.x + right, y: PLACE.y },
});

/** Player a and b stand at the same place with empty hands. Player c is far away with the lantern. */
function gameWith(things: Thing[], carries: Item | null = null): Game {
  const game = createGame(1, ["a", "b", "c"]);
  game.island = { ground: FIELD, lighthouse: { x: 100.5, y: 100.5 } };
  game.things = things;
  for (const player of game.players) {
    player.position = player.id === "c" ? { x: 2, y: 2 } : { ...PLACE };
    player.carries = player.id === "c" ? "lantern" : null;
  }
  playerOf(game, "a").carries = carries;
  return game;
}

function playerOf(game: Game, id: string): Player {
  const player = game.players.find((each) => each.id === id);
  if (!player) throw new Error(`There is no player ${id}`);
  return player;
}

const press = (game: Game, ...ids: string[]) =>
  step(game, new Map(ids.map((id) => [id, PRESS])), TICK);
const release = (game: Game) => step(game, new Map(), TICK);
const idsOf = (game: Game) => game.things.map(({ id }) => id);

describe("picking up", () => {
  it.each(["shard", "oil"] as const)("empty hands take a %s off the ground", (kind) => {
    const after = press(gameWith([thing("one", kind, REACH / 2)]), "a");
    expect(playerOf(after, "a").carries).toBe(kind);
    expect(after.things).toEqual([]);
  });

  it("takes the nearest thing, wherever it is in the list", () => {
    const near = thing("near", "oil", REACH / 4);
    const far = thing("far", "shard", REACH / 2);
    for (const things of [
      [near, far],
      [far, near],
    ]) {
      const after = press(gameWith(things), "a");
      expect(playerOf(after, "a").carries).toBe("oil");
      expect(idsOf(after)).toEqual(["far"]);
    }
  });

  it("reaches as far as the config says and no further", () => {
    const reached = press(gameWith([thing("one", "shard", REACH)]), "a");
    expect(playerOf(reached, "a").carries).toBe("shard");
    const missed = press(gameWith([thing("one", "shard", REACH + 0.01)]), "a");
    expect(playerOf(missed, "a").carries).toBeNull();
    expect(idsOf(missed)).toEqual(["one"]);
  });

  it("happens only when the key is down", () => {
    const game = gameWith([thing("one", "shard", 0)]);
    expect(playerOf(release(game), "a").carries).toBeNull();
  });

  it("two players can't take the same thing in the same step", () => {
    const after = press(gameWith([thing("one", "shard", 0)]), "a", "b");
    expect(playerOf(after, "a").carries).toBe("shard");
    expect(playerOf(after, "b").carries).toBeNull();
    expect(after.things).toEqual([]);
  });

  it("two players take two things in the same step", () => {
    const after = press(gameWith([thing("one", "shard", 0), thing("two", "oil", 0)]), "a", "b");
    expect(playerOf(after, "a").carries).toBe("shard");
    expect(playerOf(after, "b").carries).toBe("oil");
  });

  it("the carrier can't pick anything up and keeps the lantern", () => {
    const game = gameWith([thing("one", "shard", 0)], "lantern");
    // Nobody is near who could get the lantern.
    playerOf(game, "b").position = { x: 5, y: 5 };
    const after = press(game, "a");
    expect(playerOf(after, "a").carries).toBe("lantern");
    expect(idsOf(after)).toEqual(["one"]);
  });

  it("a frozen player can't pick anything up", () => {
    const game = gameWith([thing("one", "shard", 0)]);
    playerOf(game, "a").frozen = true;
    expect(idsOf(press(game, "a"))).toEqual(["one"]);
  });
});

describe("dropping", () => {
  it("full hands put the thing at the feet and take nothing else", () => {
    const after = press(gameWith([thing("one", "oil", 0)], "shard"), "a");
    expect(playerOf(after, "a").carries).toBeNull();
    expect(after.things).toHaveLength(2);
    expect(after.things[1]).toMatchObject({ kind: "shard", position: PLACE });
  });

  it("a key that stays down acts only once, and the next press acts again", () => {
    let game = press(gameWith([thing("one", "shard", 0)]), "a");
    for (let count = 0; count < 5; count++) game = press(game, "a");
    expect(playerOf(game, "a").carries).toBe("shard");
    game = press(release(game), "a");
    expect(playerOf(game, "a").carries).toBeNull();
  });

  it("every thing on the ground has an id of its own", () => {
    let game = createGame(1, ["a", "b"]);
    for (const player of game.players) player.carries = "shard";
    for (const player of game.players) dropItem(game, player);
    expect(new Set(idsOf(game)).size).toBe(game.things.length);

    game = gameWith([], "shard");
    const ids = new Set<string>();
    for (let count = 0; count < 3; count++) {
      game = press(release(game), "a");
      for (const id of idsOf(game)) ids.add(id);
      game = press(release(game), "a");
    }
    expect(ids.size).toBe(3);
  });

  it("the lantern never lies on the ground", () => {
    const game = gameWith([], "lantern");
    dropItem(game, playerOf(game, "a"));
    expect(playerOf(game, "a").carries).toBe("lantern");
    expect(game.things).toEqual([]);
  });
});

describe("handing the lantern over", () => {
  /** Player c has the lantern and stands to the right of a and b. */
  function beside(right: number, carries: Item | null = null): Game {
    const game = gameWith([], carries);
    playerOf(game, "c").position = { x: PLACE.x + right, y: PLACE.y };
    playerOf(game, "b").position = { x: 5, y: 5 };
    return game;
  }
  const carriers = (game: Game) =>
    game.players.filter(({ carries }) => carries === "lantern").map(({ id }) => id);

  it("swaps both roles in one step", () => {
    const after = press(beside(REACH / 2), "c");
    expect(carriers(after)).toEqual(["a"]);
    expect(playerOf(after, "c").carries).toBeNull();
  });

  it("reaches as far as the config says and no further", () => {
    expect(carriers(press(beside(REACH), "c"))).toEqual(["a"]);
    expect(carriers(press(beside(REACH + 0.01), "c"))).toEqual(["c"]);
  });

  it("goes to the nearest one", () => {
    const game = beside(REACH / 2);
    playerOf(game, "b").position = { x: PLACE.x + REACH / 4, y: PLACE.y };
    expect(carriers(press(game, "c"))).toEqual(["b"]);
  });

  it("is refused for a gatherer with a shard", () => {
    const after = press(beside(REACH / 2, "shard"), "c");
    expect(carriers(after)).toEqual(["c"]);
    expect(playerOf(after, "a").carries).toBe("shard");
  });

  it("works for a gatherer who brings oil, because the oil is in the lantern first", () => {
    const after = press(beside(REACH / 2, "oil"), "c");
    expect(carriers(after)).toEqual(["a"]);
    expect(after.oil).toBe(CONFIG.oilSeconds);
  });

  it("is refused for a frozen gatherer", () => {
    const game = beside(REACH / 2);
    playerOf(game, "a").frozen = true;
    expect(carriers(press(game, "c"))).toEqual(["c"]);
  });

  it("only the carrier can do it", () => {
    expect(carriers(press(beside(REACH / 2), "a"))).toEqual(["c"]);
  });

  it("does not jump back when both press together, whoever is first in the list", () => {
    const game = beside(REACH / 2);
    expect(carriers(press(game, "a", "c"))).toEqual(["a"]);
    game.players.reverse();
    expect(carriers(press(game, "a", "c"))).toEqual(["a"]);
  });

  it("goes back only after a short wait", () => {
    const given = release(press(beside(REACH / 2), "c"));
    expect(carriers(press(given, "a"))).toEqual(["a"]);
    const early = step(given, new Map(), CONFIG.handOverWait - 4 * TICK);
    expect(carriers(press(early, "a"))).toEqual(["a"]);
    const later = step(given, new Map(), CONFIG.handOverWait);
    expect(carriers(press(later, "a"))).toEqual(["c"]);
  });
});
