import type { Room } from "@colyseus/sdk";
import { ColyseusTestServer } from "@colyseus/testing";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { type Memory, think } from "../../src/game/bots/bot.ts";
import { CONFIG } from "../../src/game/config.ts";
import type { Result } from "../../src/game/state.ts";
import { step } from "../../src/game/step.ts";
import type { GameRoom } from "../../src/server/game-room.ts";
import { server } from "../../src/server/index.ts";
import type { RoomState } from "../../src/server/room-state.ts";
import { freePort } from "./free-port.ts";

// The rules stay real, but a test can end a round at once and does not wait three minutes.
vi.mock("../../src/game/step.ts", { spy: true });
vi.mock("../../src/game/bots/bot.ts", { spy: true });

type Browser = Room<unknown, RoomState>;

/** Waits for a condition and not for a time. Gives up after five seconds. */
const eventually = (check: () => void) => vi.waitFor(check, { timeout: 5000, interval: 10 });

const endRoundWith = (result: Result) =>
  vi.mocked(step).mockImplementationOnce((game) => ({
    ...game,
    result,
    shardsDelivered: 2,
    timeLeft: CONFIG.roundSeconds - 60,
    players: game.players.map((player) => ({ ...player, frozen: true })),
  }));

const NO_END = { won: false, reason: "", seconds: 0, freezes: 0, rescues: 0 };

describe("playing again in the same room", () => {
  let colyseus: ColyseusTestServer;

  beforeAll(async () => {
    await server.listen(await freePort());
    colyseus = new ColyseusTestServer(server);
  });

  afterEach(async () => {
    await colyseus.cleanup();
    vi.mocked(think).mockReset();
  });

  afterAll(() => colyseus.shutdown());

  async function openWithTwo() {
    const a: Browser = await colyseus.sdk.create<RoomState>("lantern", { name: "Ada" });
    const b: Browser = await colyseus.sdk.joinById<RoomState>(a.roomId, { name: "Bob" });
    return { a, b };
  }

  const reaches = (phase: string, ...team: Browser[]) =>
    Promise.all(team.map(({ state }) => eventually(() => expect(state.phase).toBe(phase))));

  it("plays two rounds with the same code and team, each on a new map", async () => {
    const { a, b } = await openWithTwo();
    a.send("start");
    await reaches("playing", a, b);
    const { ground } = b.state;
    const code = a.roomId;
    expect(b.state).toMatchObject(NO_END);

    endRoundWith({ won: true, reason: "shards" });
    await reaches("ended", a, b);
    for (const { state } of [a, b]) {
      const end = { won: true, reason: "shards", seconds: 60, freezes: 2, rescues: 0 };
      expect(state).toMatchObject({ ...end, shardsDelivered: 2 });
      // The island stays behind the end screen.
      expect(state.ground).toBe(ground);
    }

    a.send("again");
    await reaches("lobby", a, b);
    for (const { state } of [a, b]) {
      expect(state).toMatchObject({ ...NO_END, shardsDelivered: 0, ground: "", host: a.sessionId });
      expect(state.players.size).toBe(0);
      expect(state.things.size).toBe(0);
      expect([...state.seats.values()].map(({ name }) => name)).toEqual(["Ada", "Bob"]);
    }

    a.send("start");
    await reaches("playing", a, b);
    expect(b.state.ground).toContain("#");
    expect(b.state.ground).not.toBe(ground);
    expect(b.state).toMatchObject({ ...NO_END, shardsDelivered: 0 });
    expect([...b.state.players.keys()]).toEqual([a.sessionId, b.sessionId]);
    expect(b.roomId).toBe(code);
  });

  it("frees the seats of players who left, and a friend can join with the code", async () => {
    const { a, b } = await openWithTwo();
    const c: Browser = await colyseus.sdk.joinById<RoomState>(a.roomId);
    a.send("start");
    await reaches("playing", b);
    await a.leave();
    endRoundWith({ won: false, reason: "time" });
    await reaches("ended", b, c);
    expect(b.state.seats.size).toBe(3);

    // The host left, so the next one decides.
    await eventually(() => expect(b.state.host).toBe(b.sessionId));
    b.send("again");
    await reaches("lobby", b, c);
    expect([...b.state.seats.keys()]).toEqual([b.sessionId, c.sessionId]);
    const d: Browser = await colyseus.sdk.joinById<RoomState>(b.roomId, { name: "Dan" });
    await eventually(() => expect(b.state.seats.get(d.sessionId)?.number).toBe(3));
  });

  it("keeps the bots, and they forget the old round", async () => {
    vi.mocked(think).mockImplementation((_game, _id, memory) => ({
      input: { move: { x: 0, y: 0 }, act: false },
      memory: memory ?? ({ round: "old" } as unknown as Memory),
    }));
    const a: Browser = await colyseus.sdk.create<RoomState>("lantern");
    a.send("addBot");
    a.send("start");
    await eventually(() => expect(vi.mocked(think).mock.lastCall?.[2]).toEqual({ round: "old" }));
    endRoundWith({ won: false, reason: "time" });
    await reaches("ended", a);
    a.send("again");
    await reaches("lobby", a);
    expect([...a.state.seats.keys()]).toEqual([a.sessionId, "bot-1"]);

    vi.mocked(think).mockClear();
    a.send("start");
    await eventually(() => expect(think).toHaveBeenCalled());
    expect(vi.mocked(think).mock.calls[0]?.[2]).toBeNull();
    await eventually(() => expect(a.state.players.has("bot-1")).toBe(true));
  });

  it("lets only the host decide, and only after the end", async () => {
    const { a, b } = await openWithTwo();
    a.send("again");
    a.send("start");
    await reaches("playing", a, b);
    a.send("again");
    const before = a.state.timeLeft;
    await eventually(() => expect(a.state.timeLeft).toBeLessThan(before - 0.2));
    expect(a.state.phase).toBe("playing");

    endRoundWith({ won: false, reason: "time" });
    await reaches("ended", a, b);
    const room = colyseus.getRoomById(a.roomId) as GameRoom;
    const read = new Promise((resolve) => room.onMessage("read", resolve));
    b.send("again");
    b.send("read");
    await read;
    expect(room.state.phase).toBe("ended");
    a.send("again");
    await reaches("lobby", a, b);
  });
});
