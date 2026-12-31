import { MatchMakeError } from "@colyseus/sdk";
import { ColyseusTestServer } from "@colyseus/testing";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { joinProblem, joinRoom, roomCode } from "../../src/client/connect.ts";
import { server } from "../../src/server/index.ts";
import { FULL, RUNNING } from "../../src/server/refusals.ts";
import { freePort } from "../server/free-port.ts";

describe("roomCode", () => {
  it.each([
    ["?room=ABCD", "ABCD"],
    ["?room=abcd", "ABCD"],
    ["?room=%20abcd+", "ABCD"],
    ["?other=1&room=abcd", "ABCD"],
  ])("finds the code in %s", (search, code) => {
    expect(roomCode(search)).toBe(code);
  });

  it.each(["", "?", "?room", "?room=", "?room=%20", "?rooms=ABCD"])(
    "finds none in '%s'",
    (search) => {
      expect(roomCode(search)).toBeNull();
    },
  );
});

describe("joinProblem", () => {
  const noSuchRoom = new MatchMakeError('room "ABCD" not found', 522);
  const NO_ANSWER = "The game server does not answer. Try again in a moment.";

  it("names the code when its room does not exist", () => {
    expect(joinProblem(noSuchRoom, "ABCD")).toBe("There is no room with the code ABCD.");
  });

  it.each([FULL, RUNNING])("shows the reason of the room: $text", ({ code, text }) => {
    expect(joinProblem(new MatchMakeError(text, code), "ABCD")).toBe(text);
  });

  it("shows the reason of the server when somebody asked too often", () => {
    const refused = new MatchMakeError("Wait a minute.", 429);
    expect(joinProblem(refused, "ABCD")).toBe("Wait a minute.");
    expect(joinProblem(refused, null)).toBe("Wait a minute.");
  });

  it("blames the server for everything else", () => {
    expect(joinProblem(new TypeError("Failed to fetch"), "ABCD")).toBe(NO_ANSWER);
    expect(joinProblem(new MatchMakeError("something else", 523), "ABCD")).toBe(NO_ANSWER);
    expect(joinProblem(noSuchRoom, null)).toBe(NO_ANSWER);
    expect(joinProblem(undefined, "ABCD")).toBe(NO_ANSWER);
  });
});

describe("joinRoom", () => {
  let colyseus: ColyseusTestServer;

  beforeAll(async () => {
    const port = await freePort();
    await server.listen(port);
    colyseus = new ColyseusTestServer(server);
    vi.stubGlobal("window", { location: { origin: `http://localhost:${port}` } });
  });

  afterAll(async () => {
    vi.unstubAllGlobals();
    await colyseus.shutdown();
  });

  it("opens a new room every time without a code, and finds a room by its code", async () => {
    const first = await joinRoom({ name: "Ada", code: null });
    const second = await joinRoom({ name: "Bob", code: null });
    expect(second.roomId).not.toBe(first.roomId);

    const friend = await joinRoom({ name: "Cem", code: first.roomId });
    expect(friend.roomId).toBe(first.roomId);
    await Promise.all([first, second, friend].map((room) => room.leave()));
  });

  it("explains that there is no room with the code", async () => {
    // No room uses this code, because the letter O is in none.
    const error = await joinRoom({ name: "Ada", code: "OOOO" }).catch((error) => error);
    expect(joinProblem(error, "OOOO")).toContain("OOOO");
  });
});
