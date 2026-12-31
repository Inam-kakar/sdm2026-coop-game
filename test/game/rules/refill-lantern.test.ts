import { describe, expect, it } from "vitest";
import { CONFIG } from "../../../src/game/config.ts";
import { isSolid } from "../../../src/game/island.ts";
import { createGame, type Game, type Item, type Player } from "../../../src/game/state.ts";
import { type Input, step } from "../../../src/game/step.ts";

const { oilSeconds: FULL, newCanSeconds: WAIT, reach: REACH } = CONFIG;
const TICK = 1 / 30;
const NOBODY = new Map<string, Input>();
/** Far from the players, so nobody freezes or picks up by accident. */
const PLACE = { x: 20, y: 20 };

/** Player a has the lantern. The others stand to the right of them on a real island. */
function gameWith(oil: number, carries: Item | null, right = 1, seed = 1): Game {
  const game = createGame(seed, ["a", "b", "c"]);
  game.oil = oil;
  for (const player of game.players) {
    player.position = { x: PLACE.x + (player.id === "a" ? 0 : right), y: PLACE.y };
    player.carries = player.id === "a" ? "lantern" : null;
  }
  playerOf(game, "b").carries = carries;
  return game;
}

function playerOf(game: Game, id: string): Player {
  const player = game.players.find((each) => each.id === id);
  if (!player) throw new Error(`There is no player ${id}`);
  return player;
}

const wait = (game: Game, seconds = TICK) => step(game, NOBODY, seconds);
const cans = (game: Game) => game.things.filter(({ kind }) => kind === "oil");

describe("a can beside the carrier", () => {
  it.each([
    ["empty", 0],
    ["half full", FULL / 2],
    ["nearly full", FULL - 1],
    ["full", FULL],
  ])("fills a lantern that is %s up to full, and is used up", (_name, oil) => {
    const after = wait(gameWith(oil, "oil"));
    expect(after.oil).toBe(FULL);
    expect(playerOf(after, "b").carries).toBeNull();
    expect(playerOf(after, "a").carries).toBe("lantern");
  });

  it("works from as far as the config says and no further", () => {
    expect(wait(gameWith(0, "oil", REACH)).oil).toBe(FULL);
    const missed = wait(gameWith(0, "oil", REACH + 0.01));
    expect(missed.oil).toBe(0);
    expect(playerOf(missed, "b").carries).toBe("oil");
  });

  it.each(["shard", null] as const)("bringing %s does nothing", (item) => {
    const after = wait(gameWith(0, item));
    expect(after.oil).toBe(0);
    expect(playerOf(after, "b").carries).toBe(item);
    expect(after.newCans).toEqual([]);
  });

  it("a frozen gatherer can't refill", () => {
    const game = gameWith(0, "oil");
    playerOf(game, "b").frozen = true;
    expect(wait(game).oil).toBe(0);
  });
});

describe("the new can", () => {
  it("appears after the wait of the config and not before", () => {
    const game = gameWith(0, "oil");
    const used = wait(game);
    expect(cans(used)).toEqual(cans(game));
    const before = wait(used, WAIT - 0.01);
    expect(cans(before)).toHaveLength(CONFIG.oilCans);
    const after = wait(before, 0.02);
    expect(cans(after)).toHaveLength(CONFIG.oilCans + 1);
    expect(cans(wait(after, WAIT * 2))).toHaveLength(CONFIG.oilCans + 1);
  });

  it("comes once for every can that was used, at different places", () => {
    const game = gameWith(0, "oil");
    playerOf(game, "c").carries = "oil";
    const after = wait(wait(game), WAIT);
    expect(cans(after)).toHaveLength(CONFIG.oilCans + 2);
    const places = after.things.map(({ position }) => `${position.x} ${position.y}`);
    expect(new Set(places).size).toBe(after.things.length);
    expect(new Set(after.things.map(({ id }) => id)).size).toBe(after.things.length);
  });

  it("never lands on a thing that is already there", () => {
    for (let seed = 0; seed < 20; seed++) {
      const game = gameWith(0, null, 1, seed);
      game.island = { ground: [".."], lighthouse: { x: 100.5, y: 100.5 } };
      game.things = [{ id: "one", kind: "shard", position: { x: 0.2, y: 0.9 } }];
      game.newCans = [WAIT];
      const [, can] = wait(game, WAIT).things;
      expect(can?.position, `seed ${seed}`).toEqual({ x: 1.5, y: 0.5 });
    }
  });

  it("does not always come back to the same place", () => {
    const game = gameWith(0, null);
    game.things = [];
    game.newCans = [WAIT];
    const first = wait(game, WAIT);
    const second = wait({ ...first, things: [], newCans: [WAIT] }, WAIT);
    expect(second.things[0]?.position).not.toEqual(first.things[0]?.position);
  });

  it("lies on free ground away from the lighthouse, and the seed decides where", () => {
    const places = new Set<string>();
    for (let seed = 0; seed < 30; seed++) {
      const play = () => wait(wait(gameWith(0, "oil", 1, seed)), WAIT);
      const after = play();
      expect(after).toEqual(play());
      const position = after.things.at(-1)?.position ?? PLACE;
      const { island } = after;
      const tile = { x: Math.floor(position.x), y: Math.floor(position.y) };
      expect(isSolid(island, tile), `seed ${seed}`).toBe(false);
      const { x, y } = island.lighthouse;
      const far = Math.hypot(position.x - x, position.y - y);
      expect(far, `seed ${seed}`).toBeGreaterThanOrEqual(CONFIG.thingDistance);
      places.add(`${position.x} ${position.y}`);
    }
    expect(places.size).toBeGreaterThan(20);
  });
});
