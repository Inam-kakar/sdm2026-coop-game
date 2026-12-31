import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/game/config.ts";
import { carrierOf, isLit, lightRadius } from "../../src/game/light.ts";
import { createGame, type Game } from "../../src/game/state.ts";

const { oilSeconds: FULL, lightRadius: RADIUS } = CONFIG;

/** A round where player b stands at 10, 10 with the lantern. */
function gameWith(oil: number): Game {
  const game = { ...createGame(1, ["a", "b", "c"]), oil };
  for (const player of game.players) {
    player.carries = player.id === "b" ? "lantern" : null;
    player.position = player.id === "b" ? { x: 10, y: 10 } : { x: 30, y: 30 };
  }
  return game;
}

describe("lightRadius", () => {
  it("shrinks evenly from full over half to empty", () => {
    expect(lightRadius(FULL)).toBeCloseTo(RADIUS.full);
    expect(lightRadius(FULL / 2)).toBeCloseTo((RADIUS.full + RADIUS.empty) / 2);
    expect(lightRadius(0)).toBeCloseTo(RADIUS.empty);
  });

  it("leaves a glow that is bigger than the body of the carrier", () => {
    expect(lightRadius(0)).toBeGreaterThan(CONFIG.bodyRadius);
    expect(lightRadius(0)).toBeLessThan(lightRadius(FULL));
  });
});

describe("carrierOf", () => {
  it("finds the player with the lantern", () => {
    expect(carrierOf(gameWith(FULL))?.id).toBe("b");
  });
});

describe("isLit", () => {
  it.each([FULL, FULL / 2, 0])("ends at the edge of the circle with %d seconds of oil", (oil) => {
    const game = gameWith(oil);
    const radius = lightRadius(oil);
    for (const [x, y] of [
      [1, 0],
      [0, -1],
      [-0.6, 0.8],
    ] as const) {
      const at = (distance: number) => ({ x: 10 + x * distance, y: 10 + y * distance });
      expect(isLit(game, at(radius - 0.001))).toBe(true);
      expect(isLit(game, at(radius + 0.001))).toBe(false);
    }
  });

  it("is dark everywhere when nobody has the lantern", () => {
    const game = gameWith(FULL);
    for (const player of game.players) player.carries = null;
    expect(isLit(game, { x: 10, y: 10 })).toBe(false);
  });
});
