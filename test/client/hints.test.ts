import { describe, expect, it } from "vitest";
import { Hints, type Moment, momentOf } from "../../src/client/hints.ts";
import { CONFIG } from "../../src/game/config.ts";
import { createGame } from "../../src/game/state.ts";
import { copyGame, RoomState } from "../../src/server/room-state.ts";

const START: Moment = {
  x: 10,
  y: 10,
  carries: "",
  warmth: CONFIG.warmthSeconds,
  frozen: false,
  friendFrozen: false,
  thingNear: false,
  shardsDelivered: 0,
  oil: CONFIG.oilSeconds / 2,
};

/** For every hint: a word of it, the moment when it comes, and what the player then does. */
const CASES: [id: string, word: string, moment: Partial<Moment>, deed: Partial<Moment>][] = [
  ["walk", "Walk", {}, { x: 10.1 }],
  ["pick", "Pick up", { thingNear: true }, { carries: "shard" }],
  ["shard", "lighthouse", { carries: "shard" }, { carries: "", shardsDelivered: 1 }],
  ["oil", "oil", { carries: "oil" }, { carries: "", oil: CONFIG.oilSeconds }],
  ["lantern", "You carry the lantern", { carries: "lantern" }, { carries: "" }],
  ["cold", "cold", { warmth: 1 }, { warmth: 1.1 }],
  ["frozen", "You are frozen", { warmth: 0, frozen: true }, { frozen: false }],
  ["thaw", "friend is frozen", { carries: "lantern", friendFrozen: true }, { friendFrozen: false }],
];
const ALL = CASES.map(([id]) => id);

describe("Hints", () => {
  it.each(CASES)(
    "%s comes when it matters and goes for good when it is done",
    (id, word, moment, deed) => {
      const hints = new Hints(ALL.filter((other) => other !== id));
      const now = { ...START, ...moment };
      expect(hints.next(now)).toContain(word);
      expect(hints.next(now)).toContain(word);
      expect(hints.next({ ...now, ...deed })).toBe("");
      expect(hints.next(now)).toBe("");

      const laterRound = new Hints(hints.known);
      expect(laterRound.next(now)).toBe("");
    },
  );

  it.each(CASES.filter(([id]) => id !== "walk"))("%s stays away when it does not matter", (id) => {
    expect(new Hints(ALL.filter((other) => other !== id)).next(START)).toBe("");
  });

  it("keeps a hint when the player did something else", () => {
    const hints = new Hints(["walk", "pick"]);
    hints.next({ ...START, carries: "shard" });
    // Dropped far from the lighthouse, and then somebody else delivers one.
    hints.next(START);
    hints.next({ ...START, shardsDelivered: 1 });
    expect(hints.next({ ...START, carries: "shard", shardsDelivered: 1 })).toContain("lighthouse");
  });

  it("shows the most important hint first", () => {
    const now = { ...START, carries: "lantern", friendFrozen: true };
    expect(new Hints([]).next(now)).toContain("friend is frozen");
  });

  it("does not take a new round for a deed", () => {
    const hints = new Hints([]);
    hints.next(START);
    hints.startRound();
    expect(hints.next({ ...START, x: 30 })).toContain("Walk");
  });

  it("is quiet after the player turned it off", () => {
    const hints = new Hints([]);
    hints.turnOff();
    for (const [, , moment] of CASES) expect(hints.next({ ...START, ...moment })).toBe("");
    expect(new Hints(hints.known).next(START)).toBe("");
  });
});

describe("momentOf", () => {
  const game = createGame(7, ["a", "b"]);
  const state = new RoomState();
  copyGame(game, state);

  it("reads the own player and the friends", () => {
    const [a, b] = game.players;
    if (!a || !b) throw new Error("The round has two players");
    b.frozen = true;
    copyGame(game, state);
    expect(momentOf(state, "a")).toMatchObject({
      x: a.position.x,
      carries: a.carries ?? "",
      frozen: false,
      friendFrozen: true,
      oil: CONFIG.oilSeconds,
    });
    expect(momentOf(state, "b")).toMatchObject({ frozen: true, friendFrozen: false });
  });

  it("knows if a thing is near", () => {
    const [a] = game.players;
    const [thing] = game.things;
    if (!a || !thing) throw new Error("The round has a player and a thing");
    // Things lie at least 8 tiles from the lighthouse, and players start beside it.
    expect(momentOf(state, "a")?.thingNear).toBe(false);
    a.position = { ...thing.position };
    copyGame(game, state);
    expect(momentOf(state, "a")?.thingNear).toBe(true);
  });

  it("is null for somebody without a player", () => {
    expect(momentOf(state, "c")).toBeNull();
  });
});
