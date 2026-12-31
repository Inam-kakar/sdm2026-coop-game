import type { Room } from "@colyseus/sdk";
import { ColyseusTestServer } from "@colyseus/testing";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { type Memory, think } from "../../src/game/bots/bot.ts";
import { CONFIG } from "../../src/game/config.ts";
import { step } from "../../src/game/step.ts";
import type { GameRoom } from "../../src/server/game-room.ts";
import { server } from "../../src/server/index.ts";
import { RUNNING } from "../../src/server/refusals.ts";
import type { RoomState } from "../../src/server/room-state.ts";
import { freePort } from "./free-port.ts";

// Both stay real, but a test can look at the inputs, end a round and give a bot bad ideas.
vi.mock("../../src/game/step.ts", { spy: true });
vi.mock("../../src/game/bots/bot.ts", { spy: true });

type Browser = Room<unknown, RoomState>;

const STAND = { move: { x: 0, y: 0 }, act: false };

/** Waits for a condition and not for a time. Gives up after five seconds. */
const eventually = (check: () => void) => vi.waitFor(check, { timeout: 5000, interval: 10 });

const reaches = (phase: string, { state }: Browser) =>
  eventually(() => expect(state.phase).toBe(phase));

describe("bots in a room", () => {
  let colyseus: ColyseusTestServer;

  beforeAll(async () => {
    await server.listen(await freePort());
    colyseus = new ColyseusTestServer(server);
  });

  afterEach(async () => {
    await colyseus.cleanup();
    vi.mocked(think).mockReset();
    vi.mocked(step).mockReset();
  });

  afterAll(() => colyseus.shutdown());

  const open = (): Promise<Browser> => colyseus.sdk.create<RoomState>("lantern", { name: "Ada" });

  /** Comes back when the server has surely read everything that this browser sent before. */
  async function isRead(browser: Browser) {
    const room = colyseus.getRoomById(browser.roomId);
    const read = new Promise((resolve) => room.onMessage("read", resolve));
    browser.send("read");
    await read;
  }

  const seatsOf = ({ roomId }: Browser) => [
    ...(colyseus.getRoomById(roomId) as GameRoom).state.seats.keys(),
  ];

  /** One person and one bot in a running round. */
  async function playWithBot() {
    const host = await open();
    host.send("addBot");
    host.send("start");
    await reaches("playing", host);
    return host;
  }

  /** The input of the bot in the newest step. */
  const botInput = () => vi.mocked(step).mock.lastCall?.[1].get("bot-1");

  it("are added and removed by the host, only for empty seats", async () => {
    const host = await open();
    for (let count = 0; count < CONFIG.maxPlayers; count++) host.send("addBot");
    await eventually(() => expect(host.state.seats.size).toBe(CONFIG.maxPlayers));
    await isRead(host);
    expect(seatsOf(host)).toEqual([host.sessionId, "bot-1", "bot-2", "bot-3"]);
    expect(host.state.seats.get("bot-1")).toMatchObject({ number: 2, name: "Bot 1", bot: true });

    host.send("removeBot", "bot-2");
    await eventually(() => expect(host.state.seats.size).toBe(CONFIG.maxPlayers - 1));
    expect(seatsOf(host)).toEqual([host.sessionId, "bot-1", "bot-3"]);
    expect(host.state.host).toBe(host.sessionId);
  });

  it("are not changed by a guest or during a round, and nobody can throw out a person", async () => {
    const host = await open();
    const guest: Browser = await colyseus.sdk.joinById<RoomState>(host.roomId);
    guest.send("addBot");
    await isRead(guest);
    for (const key of [guest.sessionId, host.sessionId, undefined, 7, { key: "bot-1" }]) {
      host.send("removeBot", key);
    }
    await isRead(host);
    expect(seatsOf(host)).toEqual([host.sessionId, guest.sessionId]);

    host.send("addBot");
    host.send("start");
    await reaches("playing", host);
    host.send("addBot");
    host.send("removeBot", "bot-1");
    await isRead(host);
    expect(seatsOf(host)).toEqual([host.sessionId, guest.sessionId, "bot-1"]);
  });

  it("fill the team, so one person can start", async () => {
    const host = await playWithBot();
    expect([...host.state.players.keys()]).toEqual([host.sessionId, "bot-1"]);
    // What it does depends on the island. The tests in test/game/bots check that.
    await eventually(() => expect(botInput()).toBeDefined());
  });

  it("play with inputs that are cleaned like the ones of a person", async () => {
    vi.mocked(think).mockReturnValue({
      input: { move: { x: -300, y: 400 }, act: true },
      memory: null,
    });
    const host = await playWithBot();
    await eventually(() => expect(botInput()?.act).toBe(true));
    expect(botInput()?.move.x).toBeCloseTo(-0.6);
    expect(botInput()?.move.y).toBeCloseTo(0.8);
    // The input reaches the rules: the bot turns.
    await eventually(() => expect(host.state.players.get("bot-1")?.facingX).toBeCloseTo(-0.6));

    vi.mocked(think).mockReturnValue({
      input: { move: { x: Number.NaN, y: Number.POSITIVE_INFINITY }, act: false },
      memory: null,
    });
    await eventually(() => expect(botInput()).toEqual(STAND));
  });

  it("can't change the state, even when they try", async () => {
    vi.mocked(think).mockImplementation((game, _id, memory) => {
      game.shardsDelivered = 99;
      game.timeLeft = 1;
      game.things = [];
      for (const player of game.players) player.position = { x: -5, y: -5 };
      return { input: STAND, memory };
    });
    const host = await playWithBot();
    await eventually(() => expect(vi.mocked(think).mock.calls.length).toBeGreaterThan(5));
    const game = vi.mocked(step).mock.lastCall?.[0];
    expect(game?.shardsDelivered).toBe(0);
    expect(game?.timeLeft).toBeGreaterThan(CONFIG.roundSeconds / 2);
    expect(game?.things.length).toBeGreaterThan(0);
    for (const { position } of game?.players ?? []) expect(position.x).toBeGreaterThan(0);
    expect(host.state.shardsDelivered).toBe(0);
  });

  it("remember things from one step to the next, each for itself", async () => {
    vi.mocked(think).mockImplementation((_game, id, memory) => ({
      input: STAND,
      memory: {
        id,
        steps: ((memory as unknown as { steps: number } | null)?.steps ?? 0) + 1,
      } as unknown as Memory,
    }));
    const host = await open();
    host.send("addBot");
    host.send("addBot");
    host.send("start");
    await eventually(() => expect(vi.mocked(think).mock.calls.length).toBeGreaterThan(7));
    const memoriesOf = (id: string) =>
      vi
        .mocked(think)
        .mock.calls.filter((call) => call[1] === id)
        .map((call) => call[2]);
    for (const id of ["bot-1", "bot-2"]) {
      expect(memoriesOf(id).slice(0, 3)).toEqual([null, { id, steps: 1 }, { id, steps: 2 }]);
    }
  });

  it("make room for a friend when the lobby is full", async () => {
    const host = await open();
    for (let count = 1; count < CONFIG.maxPlayers; count++) host.send("addBot");
    await isRead(host);
    const friend: Browser = await colyseus.sdk.joinById<RoomState>(host.roomId, { name: "Bob" });
    expect(seatsOf(host).sort()).toEqual(
      [host.sessionId, "bot-1", "bot-2", friend.sessionId].sort(),
    );
    await eventually(() =>
      expect(host.state.seats.get(friend.sessionId)).toMatchObject({ number: 4, name: "Bob" }),
    );
  });

  it("give their player to a friend who joins a running round", async () => {
    // The bot stands still, so its place can be compared.
    vi.mocked(think).mockReturnValue({ input: STAND, memory: null });
    const host = await playWithBot();
    const bot = host.state.players.get("bot-1")?.toJSON();
    const friend: Browser = await colyseus.sdk.joinById<RoomState>(host.roomId, { name: "Bob" });
    await eventually(() => expect(host.state.players.has(friend.sessionId)).toBe(true));
    // The same player with the same item at the same place. Only its key is new.
    expect(host.state.players.get(friend.sessionId)?.toJSON()).toEqual(bot);
    expect(host.state.players.size).toBe(2);
    expect(host.state.seats.get(friend.sessionId)).toMatchObject({ name: "Bob", bot: false });

    const input = friend.input();
    Object.assign(input.data, { x: -1, y: 0, act: false });
    input.send();
    await eventually(() =>
      expect(host.state.players.get(friend.sessionId)?.facingX).toBeCloseTo(-1),
    );
    // Now no bot is left.
    await expect(colyseus.sdk.joinById(host.roomId)).rejects.toThrow(RUNNING.text);
  });
});
