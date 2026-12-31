import { describe, expect, it } from "vitest";
import { CONFIG } from "../../../src/game/config.ts";
import { createGame, type Game } from "../../../src/game/state.ts";
import { type Input, step } from "../../../src/game/step.ts";

const NOBODY = new Map<string, Input>();
const { allFrozenSeconds: FROZEN, roundSeconds: ROUND } = CONFIG;

const WON = { won: true, reason: "shards" };
const TIME_OVER = { won: false, reason: "time" };
const ALL_FROZEN = { won: false, reason: "frozen" };

/**
 * Three players. The first one has the lantern, and as many gatherers as asked are frozen. They
 * are out of reach, so nobody thaws them. The others stand in the light and stay warm.
 */
function gameWith({ frozen = 0, ...change }: { frozen?: number } & Partial<Game>): Game {
  const game = createGame(1, ["a", "b", "c"]);
  for (const [index, player] of game.players.entries()) {
    player.carries = index === 0 ? "lantern" : null;
    player.frozen = index > 0 && index <= frozen;
    player.position = { x: player.frozen ? 10 + 2 * CONFIG.reach : 10, y: 10 };
  }
  return { ...game, ...change };
}

describe("winning", () => {
  it("needs enough shards, and one less is not enough", () => {
    const { shardsNeeded } = gameWith({});
    const resultWith = (shardsDelivered: number) =>
      step(gameWith({ shardsDelivered }), NOBODY, 0.1).result;
    expect(resultWith(shardsNeeded - 1)).toBeNull();
    expect(resultWith(shardsNeeded)).toEqual(WON);
    expect(resultWith(shardsNeeded + 1)).toEqual(WON);
  });

  it("comes before losing in the same step", () => {
    const { shardsNeeded: shardsDelivered } = gameWith({});
    expect(step(gameWith({ shardsDelivered }), NOBODY, ROUND).result).toEqual(WON);
    const frozen = gameWith({ shardsDelivered, frozen: 2, frozenSeconds: FROZEN });
    expect(step(frozen, NOBODY, 0.1).result).toEqual(WON);
  });
});

describe("losing because of the time", () => {
  it("happens when the clock is at zero and not before", () => {
    const early = step(gameWith({}), NOBODY, ROUND - 0.5);
    expect(early.result).toBeNull();
    const late = step(early, NOBODY, 0.5);
    expect(late.result).toEqual(TIME_OVER);
    expect(late.timeLeft).toBe(0);
  });
});

describe("losing because all gatherers are frozen", () => {
  it("happens after some seconds, although the carrier is not frozen", () => {
    const early = step(gameWith({ frozen: 2 }), NOBODY, FROZEN - 0.5);
    expect(early.result).toBeNull();
    expect(step(early, NOBODY, 0.5).result).toEqual(ALL_FROZEN);
  });

  it("does not happen while one gatherer can still walk", () => {
    expect(step(gameWith({ frozen: 1 }), NOBODY, FROZEN * 2).result).toBeNull();
  });

  it("starts to count again when somebody was thawed", () => {
    const almost = step(gameWith({ frozen: 2 }), NOBODY, FROZEN - 0.5);
    for (const player of almost.players) if (player.id === "b") player.frozen = false;
    const thawed = step(almost, NOBODY, 0.1);
    for (const player of thawed.players) if (player.id === "b") player.frozen = true;
    const again = step(thawed, NOBODY, FROZEN - 0.5);
    expect(again.result).toBeNull();
    expect(step(again, NOBODY, 0.5).result).toEqual(ALL_FROZEN);
  });

  it("is the reason only when it comes before the end of the time", () => {
    const resultWith = (timeLeft: number) =>
      step(gameWith({ frozen: 2, timeLeft }), NOBODY, FROZEN * 3).result;
    expect(resultWith(FROZEN * 2)).toEqual(ALL_FROZEN);
    expect(resultWith(FROZEN / 2)).toEqual(TIME_OVER);
  });
});

describe("after the end", () => {
  it("nothing changes any more, and the step still gives a copy", () => {
    const ended = step(gameWith({}), NOBODY, ROUND);
    const input: Input = { move: { x: 1, y: 0 }, act: true };
    const after = step(ended, new Map([["b", input]]), 1);
    expect(after).toEqual(ended);
    expect(after).not.toBe(ended);
  });
});
