import { describe, expect, it } from "vitest";
import { createGame } from "../../../src/game/state.ts";
import { type Input, step } from "../../../src/game/step.ts";

const NOBODY = new Map<string, Input>();
const go = (x: number, y: number): Input => ({ move: { x, y }, act: false });

describe("turnPlayers", () => {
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
});
