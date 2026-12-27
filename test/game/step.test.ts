import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/game/config.ts";
import { createRandom } from "../../src/game/random.ts";
import { createGame, type Game } from "../../src/game/state.ts";
import { direction, type Input, step } from "../../src/game/step.ts";

const NOBODY = new Map<string, Input>();
const go = (x: number, y: number): Input => ({ move: { x, y }, act: false });

/** Plays with inputs that look like people, but are the same every time. */
function play(seed: number, steps: number): Game {
  const random = createRandom(seed + 1000);
  const key = () => Math.floor(random() * 3) - 1;
  let game = createGame(seed, ["a", "b", "c"]);
  for (let count = 0; count < steps; count++) {
    const inputs = new Map(
      game.players.map(({ id }) => [id, { move: { x: key(), y: key() }, act: random() < 0.2 }]),
    );
    game = step(game, inputs, 1 / 30);
  }
  return game;
}

describe("step", () => {
  it("gives the same result for the same seed and inputs", () => {
    for (let seed = 0; seed < 20; seed++) expect(play(seed, 300)).toEqual(play(seed, 300));
  });

  it("gives another result for other inputs", () => {
    expect(play(1, 300)).not.toEqual(play(2, 300));
  });

  it("does not change the old state", () => {
    const game = createGame(1, ["a", "b"]);
    const before = structuredClone(game);
    step(game, new Map([["a", go(1, 0)]]), 1);
    expect(game).toEqual(before);
  });

  it("takes the time off the clock and stops at zero", () => {
    const game = createGame(1, ["a", "b"]);
    expect(step(game, NOBODY, 1.5).timeLeft).toBe(CONFIG.roundSeconds - 1.5);
    expect(step(game, NOBODY, CONFIG.roundSeconds).timeLeft).toBe(0);
    expect(step(game, NOBODY, CONFIG.roundSeconds + 1).timeLeft).toBe(0);
    expect(step(game, NOBODY, 0)).toEqual(game);
  });

  it.each([-1, Number.NaN, Number.POSITIVE_INFINITY])("refuses %d seconds", (seconds) => {
    expect(() => step(createGame(1, ["a", "b"]), NOBODY, seconds)).toThrow("Time can't move");
  });

  it("turns a player, who keeps looking there after letting go", () => {
    const turned = step(createGame(1, ["a", "b"]), new Map([["a", go(-1, 0)]]), 0.1);
    expect(turned.players[0]?.facing).toEqual({ x: -1, y: 0 });
    expect(step(turned, NOBODY, 0.1).players[0]?.facing).toEqual({ x: -1, y: 0 });
  });

  it("does not turn a frozen player", () => {
    const game = createGame(1, ["a", "b"]);
    for (const player of game.players) player.frozen = true;
    expect(step(game, new Map([["a", go(-1, 0)]]), 0.1).players).toEqual(game.players);
  });

  it("ignores the input of somebody who does not play", () => {
    const game = createGame(1, ["a", "b"]);
    expect(step(game, new Map([["stranger", go(1, 0)]]), 0)).toEqual(game);
  });
});

describe("direction", () => {
  it("always has length 1, so nobody gets faster with bigger numbers", () => {
    expect(direction(go(1, 0))).toEqual({ x: 1, y: 0 });
    expect(direction(go(999, 0))).toEqual({ x: 1, y: 0 });
    const diagonal = direction(go(1, 1));
    expect(Math.hypot(diagonal?.x ?? 0, diagonal?.y ?? 0)).toBeCloseTo(1);
  });

  it.each([
    ["no input", undefined],
    ["no key", go(0, 0)],
    ["no number", go(Number.NaN, 1)],
    ["an endless number", go(Number.POSITIVE_INFINITY, 0)],
    ["a number that is too big", go(1e200, 1e200)],
  ])("is null for %s", (_name, input) => {
    expect(direction(input)).toBeNull();
  });
});
