import { MatchMakeError } from "@colyseus/sdk";
import { describe, expect, it } from "vitest";
import { joinProblem, roomCode } from "../../src/client/connect.ts";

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
  const NO_ANSWER = "The game server does not answer. Reload the page to try again.";

  it("names the code when its room does not exist or is full", () => {
    expect(joinProblem(noSuchRoom, "ABCD")).toBe(
      "There is no free place in a room with the code ABCD.",
    );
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
