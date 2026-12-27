import { describe, expect, it } from "vitest";
import { createGame } from "../../src/game/state.ts";
import { copyGame, RoomState } from "../../src/server/room-state.ts";

const WAITING = {
  playing: false,
  timeLeft: 0,
  oil: 0,
  shardsDelivered: 0,
  shardsNeeded: 0,
  players: {},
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

    const state = new RoomState();
    copyGame(game, state);
    expect(state.toJSON()).toEqual({
      playing: true,
      timeLeft: 11,
      oil: 12,
      shardsDelivered: 1,
      shardsNeeded: 4,
      players: {
        a: { x: 21, y: 22, facingX: -1, facingY: 0, carries: "shard", warmth: 3, frozen: true },
        b: { x: 31, y: 32, facingX: 0, facingY: -1, carries: "", warmth: 5, frozen: false },
      },
    });
  });

  it("forgets a player who is not in the next round", () => {
    const state = new RoomState();
    copyGame(createGame(1, ["a", "b", "c"]), state);
    copyGame(createGame(1, ["a", "c"]), state);
    expect([...state.players.keys()]).toEqual(["a", "c"]);
  });

  it("shows that the room waits when there is no game", () => {
    const state = new RoomState();
    expect(state.toJSON()).toEqual(WAITING);
    copyGame(createGame(1, ["a", "b"]), state);
    copyGame(null, state);
    expect(state.toJSON()).toEqual(WAITING);
  });
});
