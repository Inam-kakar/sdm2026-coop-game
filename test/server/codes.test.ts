import { ColyseusTestServer } from "@colyseus/testing";
import { matchMaker } from "colyseus";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { CONFIG } from "../../src/game/config.ts";
import { CODE_COUNT, RoomCodes, roomCodes } from "../../src/server/codes.ts";
import { GameRoom } from "../../src/server/game-room.ts";
import { server } from "../../src/server/index.ts";
import { FULL } from "../../src/server/refusals.ts";
import { freePort } from "./free-port.ts";

/** What Colyseus calls a room before it gets a code. */
const NO_CODE = "aB3_xY-9z";

/** Codes with a search that always starts at the same place. */
function codesFrom(start: number) {
  const codes = new RoomCodes();
  codes.random = () => start;
  return codes;
}

describe("the room codes", () => {
  // Reserves every code there is, so this one test also proves the letters and the end.
  it("gives out every code once, without letters that look alike, and then says so", () => {
    const codes = new RoomCodes();
    const given = new Set<string>();
    for (let count = 0; count < CODE_COUNT; count++) {
      // Starts at another code every time. From one fixed place this test would take minutes.
      codes.random = () => count;
      given.add(codes.reserve(NO_CODE));
    }
    expect(given.size).toBe(CODE_COUNT);
    expect([...given].filter((code) => !/^[A-Z]{4}$/.test(code))).toEqual([]);
    expect([...given].filter((code) => /[ILOQU]/.test(code))).toEqual([]);

    expect(() => codes.reserve(NO_CODE)).toThrow("Every room code is in use");
    codes.release("BEAR");
    expect(codes.reserve(NO_CODE)).toBe("BEAR");
  });

  it("goes on with the first code after the last one", () => {
    const codes = codesFrom(CODE_COUNT - 1);
    expect([1, 2, 3].map(() => codes.reserve(NO_CODE))).toEqual(["ZZZZ", "AAAA", "AAAB"]);
  });

  it("starts the search at a random place", () => {
    expect(codesFrom(0).reserve(NO_CODE)).toBe("AAAA");
    expect(codesFrom(1).reserve(NO_CODE)).toBe("AAAB");
    expect(codesFrom(CODE_COUNT - 1).reserve(NO_CODE)).toBe("ZZZZ");
  });

  it("stays inside the codes with the real random numbers", () => {
    const { random } = new RoomCodes();
    for (let count = 0; count < 100; count++) {
      const start = random();
      expect(Number.isInteger(start) && start >= 0 && start < CODE_COUNT).toBe(true);
    }
  });

  it("lets a room keep its code, but only when no other room has it", () => {
    const codes = codesFrom(0);
    expect(codes.reserve("BEAR")).toBe("BEAR");
    expect(codes.reserve("BEAR")).toBe("AAAA");
  });

  it.each(["bear", "BOAR", "BEA", "BEARS", "", "BEAR\n"])("does not keep %j as a code", (text) => {
    expect(codesFrom(0).reserve(text)).toBe("AAAA");
  });
});

/** Waits for a condition and not for a time. Gives up after five seconds. */
const eventually = (check: () => void) => vi.waitFor(check, { timeout: 5000, interval: 10 });

/** Gets its code and breaks before it is open. */
class BrokenRoom extends GameRoom {
  override onCreate() {
    super.onCreate();
    throw new Error("broken on purpose");
  }
}

// The server of the game itself, with real connections.
describe("a room with a code", () => {
  let colyseus: ColyseusTestServer;

  beforeAll(async () => {
    server.define("broken", BrokenRoom);
    await server.listen(await freePort());
    colyseus = new ColyseusTestServer(server);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await colyseus.cleanup();
  });

  afterAll(() => colyseus.shutdown());

  const create = () => colyseus.sdk.create("lantern");
  const join = (code: string) => colyseus.sdk.joinById(code);
  /** Every search for a free code starts at AAAA from now on. */
  const startAtFirstCode = () => vi.spyOn(roomCodes, "random").mockReturnValue(0);

  it("brings two friends together, and nobody else", async () => {
    const a = await create();
    const stranger = await create();
    expect(a.roomId).toMatch(/^[A-Z]{4}$/);
    const b = await join(a.roomId);
    expect(b.roomId).toBe(a.roomId);
    expect(stranger.roomId).not.toBe(a.roomId);
    const players = Array.from(colyseus.getRoomById(a.roomId).clients, (c) => c.sessionId);
    expect(players).toEqual([a.sessionId, b.sessionId]);
  });

  it("gets its own code when many rooms open at the same moment", async () => {
    startAtFirstCode();
    const rooms = await Promise.all([create(), create(), create(), create(), create()]);
    const codes = rooms.map(({ roomId }) => roomId).sort();
    expect(codes).toEqual(["AAAA", "AAAB", "AAAC", "AAAD", "AAAE"]);
  });

  // Vite opens the rooms again after a code change and hands in the old id in the same way.
  it("keeps the code that it had before", async () => {
    startAtFirstCode();
    const { roomId } = await matchMaker.handleCreateRoom("lantern", {}, undefined, "BEAR");
    expect(roomId).toBe("BEAR");
    expect((await join("BEAR")).roomId).toBe("BEAR");
  });

  it("gives its code back when the last player leaves", async () => {
    startAtFirstCode();
    const a = await create();
    const b = await join("AAAA");
    await a.leave();
    expect((await create()).roomId).toBe("AAAB");
    await b.leave();
    await eventually(() => expect(colyseus.getRoomById("AAAA")).toBeUndefined());
    expect((await create()).roomId).toBe("AAAA");
  });

  it("gives its code back after an error in the game", async () => {
    startAtFirstCode();
    vi.spyOn(console, "error").mockImplementation(() => {});
    await create();
    colyseus.getRoomById("AAAA").setFixedTimestep(() => {
      throw new Error("broken on purpose");
    }, 30);
    await eventually(() => expect(colyseus.getRoomById("AAAA")).toBeUndefined());
    expect((await create()).roomId).toBe("AAAA");
  });

  it("gives its code back when it breaks before it is open", async () => {
    startAtFirstCode();
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(colyseus.sdk.create("broken")).rejects.toThrow("broken on purpose");
    expect((await create()).roomId).toBe("AAAA");
  });

  it("tells the player when every code is in use, and the server goes on", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const a = await create();
    const taken: string[] = [];
    vi.spyOn(roomCodes, "random").mockImplementation(() => taken.length);
    try {
      while (taken.length < CODE_COUNT - 1) taken.push(roomCodes.reserve(NO_CODE));
      await expect(create()).rejects.toThrow("Every room code is in use");
    } finally {
      for (const code of taken) roomCodes.release(code);
    }
    expect((await join(a.roomId)).roomId).toBe(a.roomId);
    await create();
  });

  // The browser makes capitals before it asks. The server itself knows only capitals.
  it.each([
    ["a code of no room", "ZZZZ", "not found"],
    ["small letters", "aaaa", "not found"],
    ["a name from JavaScript", "__proto__", "not found"],
    ["a very long text", "A".repeat(5000), "not found"],
    ["signs", "%00%F0%9F%92%A1'\"<b>", "not found"],
    ["a path", "../../health", "Not Found"],
  ])("refuses %s and goes on", async (_name, code, message) => {
    startAtFirstCode();
    await create();
    await expect(join(code)).rejects.toThrow(message);
    expect((await join("AAAA")).roomId).toBe("AAAA");
  });

  it("refuses a player when the room is full", async () => {
    const { roomId } = await create();
    for (let count = 1; count < CONFIG.maxPlayers; count++) await join(roomId);
    await expect(join(roomId)).rejects.toThrow(FULL.text);
    expect(colyseus.getRoomById(roomId).clients.length).toBe(CONFIG.maxPlayers);
  });
});
