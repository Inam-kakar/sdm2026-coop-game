import { ColyseusTestServer } from "@colyseus/testing";
import { CloseCode } from "colyseus";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { CONFIG } from "../../src/game/config.ts";
import { createGame } from "../../src/game/state.ts";
import { GameRoom } from "../../src/server/game-room.ts";
import { server } from "../../src/server/index.ts";
import { FULL, RUNNING } from "../../src/server/refusals.ts";
import { freePort } from "./free-port.ts";

const SEED = 7;

/** The real room, but with a known seed and a counter for the rounds. */
class TestRoom extends GameRoom {
  rounds = 0;

  protected override nextSeed() {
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
    a.send("start");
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
    expect(a.state.phase).toBe("playing");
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
    a.send("start", { seed: wish });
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

  describe("in the lobby", () => {
    /** Friends with these names, who came in this order. */
    async function openLobby(...names: unknown[]) {
      const room = await open();
      const team: Awaited<ReturnType<typeof colyseus.connectTo<TestRoom>>>[] = [];
      for (const name of names) team.push(await colyseus.connectTo(room, { name }));
      const [a, b] = team;
      if (!a || !b) throw new Error("A lobby needs two");
      for (const { state } of team) {
        await eventually(() => expect(state.seats.size).toBe(names.length));
      }
      return { room, team, a, b };
    }

    /** Asks the room something and comes back when it has surely read the message. */
    async function ask(room: TestRoom, client: { send(type: string): void }, wish: string) {
      const read = new Promise((resolve) => room.onMessage("read", resolve));
      client.send(wish);
      client.send("read");
      await read;
    }

    it("shows everybody the seats with clean names, and no round", async () => {
      const { room, team, a, b } = await openLobby("  Ada\n", { evil: true });
      for (const { state } of team) {
        expect(state.toJSON()).toMatchObject({
          ...{ phase: "lobby", host: a.sessionId, players: {}, ground: "", timeLeft: 0 },
          seats: {
            [a.sessionId]: { number: 1, name: "Ada", bot: false },
            [b.sessionId]: { number: 2, name: "Player 2", bot: false },
          },
        });
      }
      expect(room.rounds).toBe(0);
    });

    it("starts the round with everybody when the host says so", async () => {
      const { room, team, a } = await openLobby("Ada", "Bob", "Cleo");
      a.send("start");
      for (const { state } of team) {
        await eventually(() => expect(state.phase).toBe("playing"));
        expect([...state.players.keys()]).toEqual(team.map(({ sessionId }) => sessionId));
        expect(state.shardsNeeded).toBe(CONFIG.shardsToWin[3]);
      }
      expect(room.rounds).toBe(1);
    });

    it("does not start for anybody else", async () => {
      const { room, b } = await openLobby("Ada", "Bob");
      await ask(room, b, "start");
      expect(room.rounds).toBe(0);
    });

    it("does not start with one player", async () => {
      const room = await open();
      const a = await colyseus.connectTo(room);
      await ask(room, a, "start");
      expect(room.rounds).toBe(0);
    });

    it("does not start a round twice", async () => {
      const { room, a } = await openLobby("Ada", "Bob");
      await ask(room, a, "start");
      await ask(room, a, "start");
      expect(room.rounds).toBe(1);
    });

    it("gives the lobby to the next player when the host leaves", async () => {
      const { room, a, b } = await openLobby("Ada", "Bob", "Cleo");
      await a.leave();
      await eventually(() => expect(b.state.host).toBe(b.sessionId));
      await eventually(() => expect(b.state.seats.size).toBe(2));
      await ask(room, b, "start");
      expect(room.rounds).toBe(1);
    });
  });

  it("goes on when a player leaves, and the seat and the player stay", async () => {
    const { room, a, b } = await openWithTwo();
    await a.leave();
    await eventually(() => expect(b.state.host).toBe(b.sessionId));
    const before = b.state.timeLeft;
    await eventually(() => expect(b.state.timeLeft).toBeLessThan(before));
    expect([...b.state.players.keys()]).toEqual([a.sessionId, b.sessionId]);
    expect([...b.state.seats.keys()]).toEqual([a.sessionId, b.sessionId]);
    expect(room.rounds).toBe(1);
  });

  it("lets nobody into a running round, and the round goes on", async () => {
    const { room, a } = await openWithTwo();
    await expect(colyseus.sdk.joinById(room.roomId)).rejects.toMatchObject({
      ...{ code: RUNNING.code, message: RUNNING.text },
    });
    const before = a.state.timeLeft;
    await eventually(() => expect(a.state.timeLeft).toBeLessThan(before));
    expect(a.state.seats.size).toBe(2);
  });

  it("refuses a fifth client, also when many try at once", async () => {
    const room = await open();
    for (let count = 0; count < CONFIG.maxPlayers; count++) await colyseus.connectTo(room);
    const answers = [1, 2, 3].map(() => colyseus.sdk.joinById(room.roomId));
    for (const answer of answers) {
      await expect(answer).rejects.toMatchObject({ code: FULL.code, message: FULL.text });
    }
    expect(room.clients.length).toBe(CONFIG.maxPlayers);
    expect(room.state.seats.size).toBe(CONFIG.maxPlayers);
  });

  describe("when a room breaks", () => {
    type Sender = { send(type: string): void };
    const failures = {
      "in a time step": async (room: TestRoom) => {
        room.setFixedTimestep(() => {
          throw new Error("broken on purpose");
        }, 30);
      },
      "while a message is handled": async (room: TestRoom, host: Sender) => {
        room.onMessage("break", () => {
          throw new Error("broken on purpose");
        });
        host.send("break");
      },
    };

    it.each(Object.entries(failures))("%s, only that room closes", async (_name, fail) => {
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      const broken = await openWithTwo();
      const healthy = await openWithTwo();
      const codes: number[] = [];
      broken.a.onLeave((code) => codes.push(code));
      broken.b.onLeave((code) => codes.push(code));

      await fail(broken.room, broken.a);
      await eventually(() => expect(codes).toEqual([CloseCode.WITH_ERROR, CloseCode.WITH_ERROR]));
      await eventually(() => expect(colyseus.getRoomById(broken.room.roomId)).toBeUndefined());
      const [text, error] = log.mock.calls.find(([text]) => /closes after/.test(text)) ?? [];
      expect(text).toContain(broken.room.roomId);
      expect(String(error)).toContain("broken on purpose");

      const before = healthy.a.state.timeLeft;
      await eventually(() => expect(healthy.a.state.timeLeft).toBeLessThan(before));
      expect((await colyseus.http.get("/health")).data).toEqual({ status: "ok" });
      const next = await openWithTwo();
      expect(next.a.state.phase).toBe("playing");
    });
  });
});
