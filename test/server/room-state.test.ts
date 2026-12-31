import { Encoder } from "@colyseus/schema";
import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/game/config.ts";
import { createGame } from "../../src/game/state.ts";
import { step } from "../../src/game/step.ts";
import {
  copyGame,
  copyIsland,
  copyRound,
  copySeats,
  RoomState,
} from "../../src/server/room-state.ts";
import { Seats } from "../../src/server/seats.ts";

const LOBBY = {
  phase: "lobby",
  host: "",
  seats: {},
  ...{ won: false, reason: "", seconds: 0, freezes: 0, rescues: 0 },
  timeLeft: 0,
  oil: 0,
  shardsDelivered: 0,
  shardsNeeded: 0,
  ground: "",
  lighthouseX: 0,
  lighthouseY: 0,
  players: {},
  things: {},
};

describe("copyGame", () => {
  it("copies every value of the round and its players", () => {
    // Every number is different, so a mixed up field can't hide.
    const game = { ...createGame(1, ["a", "b"]), timeLeft: 11, oil: 12, shardsDelivered: 1 };
    const [a, b] = game.players;
    if (!a || !b) throw new Error("The round has no players");
    Object.assign(a, { position: { x: 21, y: 22 }, facing: { x: -1, y: 0 }, carries: "shard" });
    Object.assign(a, { warmth: 3, frozen: true });
    Object.assign(b, { position: { x: 31, y: 32 }, facing: { x: 0, y: -1 }, carries: null });
    Object.assign(b, { warmth: 5, frozen: false });
    game.things = [
      { id: "shard-1", kind: "shard", position: { x: 41, y: 42 } },
      { id: "oil-1", kind: "oil", position: { x: 43, y: 44 } },
    ];

    const state = new RoomState();
    copyGame(game, state);
    expect(state.toJSON()).toEqual({
      // The phase and the team are not here. The room and copySeats copy them.
      ...{ phase: "lobby", host: "", seats: {} },
      ...{ won: false, reason: "", seconds: 0, freezes: 0, rescues: 0 },
      timeLeft: 11,
      oil: 12,
      shardsDelivered: 1,
      shardsNeeded: CONFIG.shardsToWin[2],
      // The map is not here. Only copyIsland copies it.
      ground: "",
      lighthouseX: 0,
      lighthouseY: 0,
      players: {
        a: {
          ...{ number: 1, x: 21, y: 22, facingX: -1, facingY: 0 },
          ...{ carries: "shard", warmth: 3, frozen: true },
        },
        b: {
          ...{ number: 2, x: 31, y: 32, facingX: 0, facingY: -1 },
          ...{ carries: "", warmth: 5, frozen: false },
        },
      },
      things: {
        "shard-1": { kind: "shard", x: 41, y: 42 },
        "oil-1": { kind: "oil", x: 43, y: 44 },
      },
    });
  });

  it("forgets a player who is not in the next round", () => {
    const state = new RoomState();
    copyGame(createGame(1, ["a", "b", "c"]), state);
    copyGame(createGame(1, ["a", "c"]), state);
    expect([...state.players.keys()]).toEqual(["a", "c"]);
    expect([...state.players.values()].map(({ number }) => number)).toEqual([1, 2]);
  });

  it("shows zeros when there is no game", () => {
    const state = new RoomState();
    expect(state.toJSON()).toEqual(LOBBY);
    copyGame(createGame(1, ["a", "b"]), state);
    copyGame(null, state);
    expect(state.toJSON()).toEqual(LOBBY);
  });
});

describe("copyRound", () => {
  it("copies how the round ended and its numbers", () => {
    const stats = { seconds: 61, shardsDelivered: 1, shardsNeeded: 4, freezes: 3, rescues: 2 };
    const game = createGame(1, ["a", "b"]);
    const state = new RoomState();
    copyRound({ phase: "playing", game, stats }, state);
    expect(state).toMatchObject({ phase: "playing", won: false, reason: "" });

    game.result = { won: true, reason: "shards" };
    copyRound({ phase: "ended", game, stats }, state);
    expect(state).toMatchObject({ phase: "ended", won: true, reason: "shards" });
    expect(state).toMatchObject({ seconds: 61, freezes: 3, rescues: 2 });
    expect(state.players.size).toBe(2);

    copyRound({ phase: "lobby" }, state);
    expect(state.toJSON()).toEqual(LOBBY);
  });
});

describe("copySeats", () => {
  it("copies the team and its host, and gives a name to a player without one", () => {
    const seats = new Seats();
    seats.add("a", "Ada");
    seats.add("b", "");
    seats.addBot();
    const state = new RoomState();
    copySeats(seats, state);
    expect(state.toJSON()).toEqual({
      ...LOBBY,
      host: "a",
      seats: {
        a: { number: 1, name: "Ada", bot: false },
        b: { number: 2, name: "Player 2", bot: false },
        "bot-1": { number: 3, name: "Bot 1", bot: true },
      },
    });
  });

  it("forgets a player who left, and the others move up", () => {
    const seats = new Seats();
    for (const key of ["a", "b", "c"]) seats.add(key, "");
    const state = new RoomState();
    copySeats(seats, state);
    seats.remove("a");
    copySeats(seats, state);
    expect(state.host).toBe("b");
    expect(state.seats.toJSON()).toEqual({
      b: { number: 1, name: "Player 1", bot: false },
      c: { number: 2, name: "Player 2", bot: false },
    });
  });
});

describe("copyIsland", () => {
  it("copies the map and the place of the lighthouse", () => {
    const game = createGame(1, ["a", "b"]);
    game.island.lighthouse = { x: 21.5, y: 22.5 };
    const state = new RoomState();
    copyIsland(game, state);
    expect(state.ground.split("\n")).toEqual(game.island.ground);
    expect(state).toMatchObject({ lighthouseX: 21.5, lighthouseY: 22.5 });
  });

  it("takes the map away when there is no game", () => {
    const state = new RoomState();
    copyIsland(createGame(1, ["a", "b"]), state);
    copyIsland(null, state);
    expect(state.toJSON()).toEqual(LOBBY);
  });

  it("sends the map when the round starts, and not with a step", () => {
    const state = new RoomState();
    const encoder = new Encoder(state);
    /** The number of bytes that go to the browsers now. */
    const send = () => {
      const { byteLength } = encoder.encode();
      encoder.discardChanges();
      return byteLength;
    };
    const game = createGame(1, ["a", "b"]);
    const tiles = game.island.ground.join("").length;
    copyIsland(game, state);
    copyGame(game, state);
    expect(send()).toBeGreaterThan(tiles);

    const input = { move: { x: -1, y: 0 }, act: false };
    copyGame(step(game, new Map([["a", input]]), 1), state);
    const bytes = send();
    expect(bytes).toBeGreaterThan(0);
    expect(bytes).toBeLessThan(100);
  });
});
