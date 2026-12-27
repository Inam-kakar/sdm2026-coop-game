import { ColyseusTestServer } from "@colyseus/testing";
import { CloseCode } from "colyseus";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { CONFIG } from "../../src/game/config.ts";
import { createGame } from "../../src/game/state.ts";
import { GameRoom } from "../../src/server/game-room.ts";
import { server } from "../../src/server/index.ts";
import { freePort } from "./free-port.ts";

const SEED = 7;

/** The real room, but with a known seed, a counter for the rounds and a way to break it. */
class TestRoom extends GameRoom {
  rounds = 0;
  failsNextRound = false;

  protected override nextSeed() {
    if (this.failsNextRound) throw new Error("broken on purpose");
    this.rounds++;
    return SEED;
  }
}

/** Waits for a condition and not for a time. Gives up after five seconds. */
const eventually = (check: () => void) => vi.waitFor(check, { timeout: 5000, interval: 10 });

// The server of the game itself, with real connections. Only the test room is added.
describe("the game room", () => {
  let colyseus: ColyseusTestServer;

  beforeAll(async () => {
    server.define("test", TestRoom);
    await server.listen(await freePort());
    colyseus = new ColyseusTestServer(server);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await colyseus.cleanup();
  });

  afterAll(() => colyseus.shutdown());

  const open = (options = {}) => colyseus.createRoom<TestRoom>("test", options);

  async function openWithTwo() {
    const room = await open();
    const a = await colyseus.connectTo(room);
    const b = await colyseus.connectTo(room);
    await eventually(() => {
      expect(a.state.players.size).toBe(2);
      expect(b.state.players.size).toBe(2);
    });
    return { room, a, b };
  }

  it("is open to everybody under the name lantern", async () => {
    const a = await colyseus.sdk.joinOrCreate("lantern");
    const b = await colyseus.sdk.joinOrCreate("lantern");
    expect(b.roomId).toBe(a.roomId);
    expect(colyseus.getRoomById(a.roomId)).toBeInstanceOf(GameRoom);
  });

  it("shows both players the same round, and it is the round of the rules", async () => {
    const { a, b } = await openWithTwo();
    await eventually(() => expect(a.state.toJSON()).toEqual(b.state.toJSON()));

    const round = createGame(SEED, [a.sessionId, b.sessionId]);
    expect(a.state.playing).toBe(true);
    expect(a.state.shardsNeeded).toBe(round.shardsNeeded);
    for (const { id, position, carries } of round.players) {
      const player = a.state.players.get(id);
      expect(player?.carries).toBe(carries ?? "");
      // Numbers travel with about seven digits, so the last digits can differ.
      expect(player?.x).toBeCloseTo(position.x, 3);
      expect(player?.y).toBeCloseTo(position.y, 3);
    }
  });

  it("does not let a client choose the seed", async () => {
    const carrier = (seed: number) =>
      createGame(seed, ["a", "b"]).players.findIndex(({ carries }) => carries === "lantern");
    let wish = 0;
    while (carrier(wish) === carrier(SEED)) wish++;

    const room = await open({ seed: wish });
    const a = await colyseus.connectTo(room, { seed: wish });
    const b = await colyseus.connectTo(room, { seed: wish });
    await eventually(() => expect(a.state.players.size).toBe(2));
    const lucky = [a, b][carrier(SEED)];
    expect(a.state.players.get(lucky?.sessionId ?? "")?.carries).toBe("lantern");
  });

  it("shows a turn to both, and turns only the player who sent it", async () => {
    const { a, b } = await openWithTwo();
    const input = a.input();
    // A name inside the message changes nothing. The connection says who the sender is.
    Object.assign(input.data, { x: -1, y: 0, act: false, id: b.sessionId, sessionId: b.sessionId });
    input.send();
    for (const { state } of [a, b]) {
      await eventually(() =>
        expect(state.players.get(a.sessionId)).toMatchObject({ facingX: -1, facingY: 0 }),
      );
      expect(state.players.get(b.sessionId)).toMatchObject({ facingX: 0, facingY: 1 });
    }
  });

  it("lets the time run down in fixed steps of a 30th of a second", async () => {
    const { a } = await openWithTwo();
    await eventually(() => expect(a.state.timeLeft).toBeLessThan(CONFIG.roundSeconds - 0.3));
    const steps = (CONFIG.roundSeconds - a.state.timeLeft) * 30;
    expect(steps).toBeCloseTo(Math.round(steps), 2);
    expect(a.input().tickRate).toBe(30);
  });

  it("starts a new round whenever somebody joins or leaves, and waits alone", async () => {
    const room = await open();
    const a = await colyseus.connectTo(room);
    await eventually(() => expect(room.clients.length).toBe(1));
    expect(a.state.toJSON()).toMatchObject({ playing: false, timeLeft: 0, players: {} });
    expect(room.rounds).toBe(0);

    const b = await colyseus.connectTo(room);
    await eventually(() => expect(a.state.shardsNeeded).toBe(CONFIG.shardsToWin[2]));
    expect(room.rounds).toBe(1);

    const c = await colyseus.connectTo(room);
    await eventually(() => expect(a.state.shardsNeeded).toBe(CONFIG.shardsToWin[3]));
    expect(room.rounds).toBe(2);

    await c.leave();
    await eventually(() => expect(a.state.shardsNeeded).toBe(CONFIG.shardsToWin[2]));
    expect([...a.state.players.keys()]).toEqual([a.sessionId, b.sessionId]);
    expect(room.rounds).toBe(3);

    await b.leave();
    await eventually(() => expect(a.state.playing).toBe(false));
    expect(a.state.toJSON()).toMatchObject({ timeLeft: 0, players: {} });
    expect(room.rounds).toBe(3);
  });

  it("refuses a fifth client", async () => {
    const room = await open();
    for (let count = 0; count < CONFIG.maxPlayers; count++) await colyseus.connectTo(room);
    await expect(colyseus.sdk.joinById(room.roomId)).rejects.toThrow("locked");
    expect(room.clients.length).toBe(4);
  });

  describe("when a room breaks", () => {
    const failures = {
      "in a time step": async (room: TestRoom) => {
        room.setFixedTimestep(() => {
          throw new Error("broken on purpose");
        }, 30);
      },
      "while somebody joins": async (room: TestRoom) => {
        room.failsNextRound = true;
        await expect(colyseus.connectTo(room)).rejects.toThrow();
      },
    };

    it.each(Object.entries(failures))("%s, only that room closes", async (_name, fail) => {
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      const broken = await openWithTwo();
      const healthy = await openWithTwo();
      const codes: number[] = [];
      broken.a.onLeave((code) => codes.push(code));
      broken.b.onLeave((code) => codes.push(code));

      await fail(broken.room);
      await eventually(() => expect(codes).toEqual([CloseCode.WITH_ERROR, CloseCode.WITH_ERROR]));
      await eventually(() => expect(colyseus.getRoomById(broken.room.roomId)).toBeUndefined());
      const [text, error] = log.mock.calls.find(([text]) => /closes after/.test(text)) ?? [];
      expect(text).toContain(broken.room.roomId);
      expect(String(error)).toContain("broken on purpose");

      const before = healthy.a.state.timeLeft;
      await eventually(() => expect(healthy.a.state.timeLeft).toBeLessThan(before));
      expect((await colyseus.http.get("/health")).data).toEqual({ status: "ok" });
      const next = await openWithTwo();
      expect(next.a.state.playing).toBe(true);
    });
  });
});
