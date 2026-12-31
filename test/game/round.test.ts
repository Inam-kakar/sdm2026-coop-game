import { describe, expect, it, vi } from "vitest";
import { CONFIG } from "../../src/game/config.ts";
import type { Inputs } from "../../src/game/input.ts";
import {
  LOBBY,
  playRound,
  type Round,
  replacePlayer,
  returnToLobby,
  startRound,
} from "../../src/game/round.ts";
import { createGame, type Game } from "../../src/game/state.ts";
import { step } from "../../src/game/step.ts";

// The rules stay real, but a test can say what happens in one step.
vi.mock("../../src/game/step.ts", { spy: true });

const IDS = ["a", "b", "c"];
const NOBODY: Inputs = new Map();

const playing = () => startRound(LOBBY, 1, IDS);
/** A round that is over because its time is over. */
const ended = () => playRound(playing(), NOBODY, CONFIG.roundSeconds);

/** The same round after a rule changed its game, without a rule that really does it. */
function change(round: Round, changeGame: (game: Game) => void): Round {
  if (round.phase !== "playing") throw new Error("Only a running round can change");
  const game = structuredClone(round.game);
  changeGame(game);
  return { ...round, game };
}

function statsOf(round: Round) {
  if (round.phase === "lobby") throw new Error("A lobby has no numbers");
  return round.stats;
}

describe("the phases of a round", () => {
  it("go from the lobby to playing, to the end and back to the lobby", () => {
    expect(LOBBY.phase).toBe("lobby");
    expect(playing().phase).toBe("playing");
    expect(playRound(playing(), NOBODY, 1).phase).toBe("playing");
    expect(ended().phase).toBe("ended");
    expect(returnToLobby(ended())).toEqual(LOBBY);
  });

  it("end in the step that has a result, and not before", () => {
    // All in one place, so the light keeps them warm and nobody freezes before the time is over.
    const together = change(playing(), (game) => {
      for (const player of game.players) player.position = { x: 10, y: 10 };
    });
    const almost = playRound(together, NOBODY, CONFIG.roundSeconds - 1);
    expect(almost).toMatchObject({ phase: "playing", game: { result: null } });
    expect(playRound(almost, NOBODY, 1)).toMatchObject({
      phase: "ended",
      game: { result: { won: false, reason: "time" } },
    });
  });

  it.each([
    ["start while playing", () => startRound(playing(), 2, IDS)],
    ["start after the end", () => startRound(ended(), 2, IDS)],
    ["play in the lobby", () => playRound(LOBBY, NOBODY, 1)],
    ["play after the end", () => playRound(ended(), NOBODY, 1)],
    ["leave a running round for the lobby", () => returnToLobby(playing())],
    ["leave the lobby for the lobby", () => returnToLobby(LOBBY)],
  ])("do not let anybody %s", (_name, wrong) => {
    expect(wrong).toThrow("in the phase");
  });

  it("do not start with a number of players that the rules don't know", () => {
    expect(() => startRound(LOBBY, 1, ["a"])).toThrow("2 to 4 players");
  });

  it("let somebody else go on with a player", () => {
    const round = playing();
    const before = structuredClone(round);
    if (round.phase !== "playing") throw new Error("The round did not start");
    const [a, b, c] = round.game.players;
    expect(replacePlayer(round, "b", "new")).toEqual({
      ...round,
      game: { ...round.game, players: [a, { ...b, id: "new" }, c] },
    });
    expect(round).toEqual(before);
    expect(replacePlayer(LOBBY, "b", "new")).toEqual(LOBBY);
  });

  it("leave the old round as it was", () => {
    const round = playing();
    const copy = structuredClone(round);
    playRound(round, new Map([["a", { move: { x: 1, y: 0 }, act: false }]]), 1);
    expect(round).toEqual(copy);
  });
});

describe("the numbers for the end screen", () => {
  it("start at zero", () => {
    const { shardsNeeded } = createGame(1, IDS);
    const zero = { seconds: 0, shardsDelivered: 0, freezes: 0, rescues: 0 };
    expect(statsOf(playing())).toEqual({ ...zero, shardsNeeded });
  });

  it("show the time and the shards", () => {
    const round = change(playRound(playing(), NOBODY, 10), (game) => {
      game.shardsDelivered = 2;
    });
    const stats = statsOf(playRound(round, NOBODY, 5));
    expect(stats.seconds).toBeCloseTo(15);
    expect(stats.shardsDelivered).toBe(2);
  });

  it("count who freezes and who is thawed, once each", () => {
    let round = playing();
    const nextStep = (...frozen: boolean[]) => {
      vi.mocked(step).mockImplementationOnce((game) => ({
        ...game,
        players: game.players.map((player, index) => ({
          ...player,
          frozen: frozen[index] === true,
        })),
      }));
      round = playRound(round, NOBODY, 1);
      const { freezes, rescues } = statsOf(round);
      return { freezes, rescues };
    };
    expect(nextStep(true, true, false)).toEqual({ freezes: 2, rescues: 0 });
    expect(nextStep(true, true, false)).toEqual({ freezes: 2, rescues: 0 });
    // One is thawed in the same step in which another one freezes.
    expect(nextStep(false, true, true)).toEqual({ freezes: 3, rescues: 1 });
    expect(nextStep(true, false, false)).toEqual({ freezes: 4, rescues: 3 });
  });
});

it("three rounds in a row have new maps and clean values", () => {
  let round = LOBBY;
  const maps = new Set<string>();
  for (const seed of [1, 2, 3]) {
    round = startRound(round, seed, IDS);
    // Nothing of the round before is left: it is the same as the first round of a new room.
    expect(round).toEqual(startRound(LOBBY, seed, IDS));
    expect(round).toMatchObject({ game: createGame(seed, IDS), stats: { seconds: 0 } });

    round = change(round, (game) => {
      game.shardsDelivered = game.shardsNeeded;
      game.things = [];
    });
    round = playRound(round, NOBODY, seed);
    if (round.phase !== "ended") throw new Error("The team has won, but the round goes on");
    expect(round.game.result).toEqual({ won: true, reason: "shards" });
    expect(round.stats.seconds).toBeCloseTo(seed);
    maps.add(round.game.island.ground.join("\n"));
    round = returnToLobby(round);
  }
  expect(maps.size).toBe(3);
});
