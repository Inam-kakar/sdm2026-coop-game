import { describe, expect, it } from "vitest";
import { createRandom } from "../../src/game/random.ts";
import { createGame, type Game } from "../../src/game/state.ts";
import { type Input, step } from "../../src/game/step.ts";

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

  it.each([-1, Number.NaN, Number.POSITIVE_INFINITY])("refuses %d seconds", (seconds) => {
    expect(() => step(createGame(1, ["a", "b"]), NOBODY, seconds)).toThrow("Time can't move");
  });

  it("ignores the input of somebody who does not play", () => {
    const game = createGame(1, ["a", "b"]);
    expect(step(game, new Map([["stranger", go(1, 0)]]), 0)).toEqual(game);
  });
});
