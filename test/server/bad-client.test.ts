import type { Room } from "@colyseus/sdk";
import { ColyseusTestServer } from "@colyseus/testing";
import { CloseCode, Protocol } from "colyseus";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { step } from "../../src/game/step.ts";
import type { GameRoom } from "../../src/server/game-room.ts";
import { server } from "../../src/server/index.ts";
import { LINES_PER_MINUTE } from "../../src/server/limited-logger.ts";
import { freePort } from "./free-port.ts";

// The rules stay real, but the tests can look at every input that reaches them.
vi.mock("../../src/game/step.ts", { spy: true });

/** Waits for a condition and not for a time. Gives up after five seconds. */
const eventually = (check: () => void) => vi.waitFor(check, { timeout: 5000, interval: 10 });

const floats = (...values: number[]) => new Uint8Array(new Float32Array(values).buffer);

/** An input as raw bytes: 128 and 129 say that x and y follow. */
const rawInput = (x: number, y: number) => [
  Protocol.ROOM_INPUT_RELIABLE,
  ...[128, ...floats(x)],
  ...[129, ...floats(y)],
];
/** The field 72 does not exist. */
const BROKEN_INPUT = [Protocol.ROOM_INPUT_RELIABLE, 200, 1, 2, 3];
const TEXT_ABC = [0xa3, 65, 66, 67];

/** Bytes that look random but are the same in every run. */
function rubbish(first: number, seed: number): number[] {
  let value = seed;
  const bytes = Array.from({ length: 1 + (seed % 40) }, () => {
    value = (Math.imul(value, 1103515245) + 12345) >>> 0;
    return (value >>> 16) & 255;
  });
  return [first, ...bytes];
}

// The server of the game itself, with real connections. Raw bytes go past the checks of the SDK.
describe("a client that breaks the rules", () => {
  let colyseus: ColyseusTestServer;

  beforeAll(async () => {
    await server.listen(await freePort());
    colyseus = new ColyseusTestServer(server);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await colyseus.cleanup();
  });

  afterAll(() => colyseus.shutdown());

  /** One honest player, who is the host, and one bad client in the same round or lobby. */
  async function openWithBad({ start = true } = {}) {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const room = await colyseus.createRoom<GameRoom>("lantern", {});
    const honest = await colyseus.connectTo(room);
    const bad = await colyseus.connectTo(room);
    const codes: number[] = [];
    bad.onLeave((code) => codes.push(code));
    if (start) honest.send("start");
    else return { room, honest, bad, codes, log };
    await eventually(() => expect(honest.state.players.size).toBe(2));
    vi.mocked(step).mockClear();
    return { room, honest, bad, codes, log };
  }

  const send = (client: Room<GameRoom>, bytes: number[]) =>
    client.connection.send(Uint8Array.from(bytes));

  /** The honest player turns left and sees it, so the room and the server still work. */
  async function expectGameGoesOn(honest: Room<GameRoom>) {
    const input = honest.input();
    Object.assign(input.data, { x: -1, y: 0, act: false });
    input.send();
    await eventually(() =>
      expect(honest.state.players.get(honest.sessionId)).toMatchObject({ facingX: -1, facingY: 0 }),
    );
  }

  /** Every input of this player that the rules saw. */
  const seenByRules = (id: string) =>
    vi.mocked(step).mock.calls.flatMap(([, inputs]) => inputs.get(id) ?? []);

  it("gets its numbers cleaned before the rules see them", async () => {
    const { honest, bad } = await openWithBad();
    send(bad, rawInput(300, 400));
    await eventually(() => {
      const { x, y } = seenByRules(bad.sessionId).at(-1)?.move ?? { x: 0, y: 0 };
      expect(x).toBeCloseTo(0.6, 5);
      expect(y).toBeCloseTo(0.8, 5);
    });
    send(bad, rawInput(Number.NaN, Number.POSITIVE_INFINITY));
    await eventually(() => expect(seenByRules(bad.sessionId).at(-1)?.move).toEqual({ x: 0, y: 0 }));
    await expectGameGoesOn(honest);
  });

  it("can't get a value past the cleaning with a message that breaks in the middle", async () => {
    const { honest, bad } = await openWithBad();
    send(bad, [...rawInput(1000, 0), 200, 1, 2, 3]);
    // The first half counts, so this also proves that the message arrived.
    await eventually(() => expect(seenByRules(bad.sessionId).at(-1)?.move).toEqual({ x: 1, y: 0 }));
    for (const { move } of seenByRules(bad.sessionId)) {
      expect(Math.hypot(move.x, move.y)).toBeLessThanOrEqual(1);
    }
    await expectGameGoesOn(honest);
  });

  it("can send random bytes of every kind without stopping the game", async () => {
    // In the lobby, because nobody can join a round that is running.
    const { room, honest, bad } = await openWithBad({ start: false });
    await bad.leave();
    // The lower five bits of the first byte are the kind of the message, the others are flags.
    for (let kind = 0; kind < 32; kind++) {
      const client = await colyseus.connectTo(room);
      const left = new Promise((resolve) => client.onLeave(resolve));
      for (let flags = 0; flags < 8; flags++) {
        const first = kind + 32 * flags;
        send(client, rubbish(first, first * 7919 + 1));
      }
      send(client, [Protocol.LEAVE_ROOM]);
      await left;
    }
    await colyseus.connectTo(room);
    honest.send("start");
    await eventually(() => expect(honest.state.players.size).toBe(2));
    await expectGameGoesOn(honest);
  });

  it("can't fill the log with broken inputs", async () => {
    const { honest, bad, codes, log } = await openWithBad();
    for (let count = 0; count < 500; count++) send(bad, BROKEN_INPUT);
    // Messages of one client arrive in order, so all broken ones are through when this one counts.
    send(bad, rawInput(1, 0));
    await eventually(() =>
      expect(honest.state.players.get(bad.sessionId)).toMatchObject({ facingX: 1, facingY: 0 }),
    );
    expect(codes).toEqual([]);
    expect(log.mock.calls.length).toBeLessThanOrEqual(LINES_PER_MINUTE);
    await expectGameGoesOn(honest);
  });

  it.each([
    ["an unknown kind of message", [Protocol.ROOM_DATA, ...TEXT_ABC], CloseCode.WITH_ERROR],
    // 1009 is the code of the websocket for "too big". The limit of Colyseus is 4096 bytes.
    ["a message that is too big", new Array(4097).fill(Protocol.ROOM_INPUT_RELIABLE), 1009],
  ])("loses the connection after %s", async (_name, bytes, code) => {
    const { room, honest, bad, codes } = await openWithBad();
    send(bad, bytes);
    await eventually(() => expect(codes).toEqual([code]));
    await eventually(() => expect(room.clients.length).toBe(1));
    await expectGameGoesOn(honest);
  });

  it("loses the connection when it floods the room", async () => {
    const { room, honest, bad, codes } = await openWithBad();
    // So many that it is too much even if they are spread over three seconds.
    for (let count = 0; count < 2400; count++) send(bad, rawInput(1, 0));
    await eventually(() => expect(codes).toEqual([CloseCode.WITH_ERROR]));
    await eventually(() => expect(room.clients.length).toBe(1));
    expect(room.clients[0]?.sessionId).toBe(honest.sessionId);
  });

  it("is not an honest player whose 60 inputs per second arrive late, all at once", async () => {
    const { honest, codes, bad: late } = await openWithBad();
    const nineSeconds = 9 * 60;
    for (let count = 1; count < nineSeconds; count++) send(late, rawInput(0, -1));
    send(late, rawInput(1, 0));
    await eventually(() =>
      expect(honest.state.players.get(late.sessionId)).toMatchObject({ facingX: 1, facingY: 0 }),
    );
    expect(codes).toEqual([]);
  });

  it("can't play for somebody else, not even with their session id", async () => {
    const { room, honest, bad } = await openWithBad();
    const address = bad.connection.url;
    const url = String(address).replace(bad.sessionId, honest.sessionId);
    expect(url).toContain(honest.sessionId);
    const thief = new WebSocket(url);
    const closed = new Promise<number>((resolve) => {
      thief.onclose = ({ code }) => resolve(code);
    });
    // It sends at once and does not wait until the room lets it in.
    thief.onopen = () => thief.send(Uint8Array.from(rawInput(1, 0)));
    expect(await closed).toBe(CloseCode.WITH_ERROR);

    expect([...room.clients].map(({ sessionId }) => sessionId)).toEqual([
      honest.sessionId,
      bad.sessionId,
    ]);
    for (const { move } of seenByRules(honest.sessionId)) expect(move).toEqual({ x: 0, y: 0 });
    await expectGameGoesOn(honest);
  });
});
