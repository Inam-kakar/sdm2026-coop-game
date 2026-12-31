import { describe, expect, it } from "vitest";
import { CONFIG } from "../../../src/game/config.ts";
import { createGame } from "../../../src/game/state.ts";
import { type Input, step } from "../../../src/game/step.ts";

const NOBODY = new Map<string, Input>();
const { oilSeconds: FULL } = CONFIG;

/** The oil that is left when a full lantern burns for some seconds in one step. */
const oilAfter = (seconds: number) => step(createGame(1, ["a", "b"]), NOBODY, seconds).oil;

describe("burnOil", () => {
  it("empties a full lantern in the time of the config", () => {
    expect(oilAfter(0)).toBe(FULL);
    expect(oilAfter(FULL / 2)).toBeCloseTo(FULL / 2);
    expect(oilAfter(FULL - 0.5)).toBeCloseTo(0.5);
    expect(oilAfter(FULL)).toBe(0);
  });

  it("never goes below empty", () => {
    expect(oilAfter(FULL + 1)).toBe(0);
  });

  it("burns the same in many short steps", () => {
    let game = createGame(1, ["a", "b"]);
    for (let count = 0; count < 30; count++) game = step(game, NOBODY, 1 / 30);
    expect(game.oil).toBeCloseTo(FULL - 1);
  });
});
