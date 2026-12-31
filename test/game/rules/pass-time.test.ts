import { describe, expect, it } from "vitest";
import { CONFIG } from "../../../src/game/config.ts";
import { createGame } from "../../../src/game/state.ts";
import { type Input, step } from "../../../src/game/step.ts";

const NOBODY = new Map<string, Input>();

describe("passTime", () => {
  it("takes the time off the clock and stops at zero", () => {
    const game = createGame(1, ["a", "b"]);
    expect(step(game, NOBODY, 1.5).timeLeft).toBe(CONFIG.roundSeconds - 1.5);
    expect(step(game, NOBODY, CONFIG.roundSeconds).timeLeft).toBe(0);
    expect(step(game, NOBODY, CONFIG.roundSeconds + 1).timeLeft).toBe(0);
    expect(step(game, NOBODY, 0)).toEqual(game);
  });
});
