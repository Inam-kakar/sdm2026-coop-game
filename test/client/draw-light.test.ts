import { describe, expect, it } from "vitest";
import { FLICKER, lightOf } from "../../src/client/draw-light.ts";
import type { ShownPlayer } from "../../src/client/draw-players.ts";
import { CONFIG } from "../../src/game/config.ts";
import { isLit } from "../../src/game/light.ts";
import { createGame } from "../../src/game/state.ts";

const PLACE = { x: 20.5, y: 18 };

function shown(number: number, carries: string, position = PLACE): ShownPlayer {
  return { number, carries, position, facing: { x: 1, y: 0 }, own: false };
}

describe("the light on the screen", () => {
  it.each([CONFIG.oilSeconds, CONFIG.oilSeconds / 2, 0])(
    "is exactly the circle of the rules with %d seconds of oil",
    (oil) => {
      const game = createGame(1, ["a", "b"]);
      game.oil = oil;
      for (const player of game.players) player.position = PLACE;
      const light = lightOf([shown(1, ""), shown(2, "lantern")], oil, 0);
      if (!light) throw new Error("There is no light");
      const { center, radius } = light;
      expect(isLit(game, { x: center.x + radius - 0.001, y: center.y })).toBe(true);
      expect(isLit(game, { x: center.x + radius + 0.001, y: center.y })).toBe(false);
    },
  );

  it("follows the player with the lantern", () => {
    const players = [shown(1, "shard", { x: 1, y: 1 }), shown(2, "lantern")];
    expect(lightOf(players, CONFIG.oilSeconds, 0)?.center).toEqual(PLACE);
  });

  it("is gone when nobody has the lantern", () => {
    expect(lightOf([shown(1, ""), shown(2, "oil")], CONFIG.oilSeconds, 0)).toBeNull();
  });

  it("flickers in its brightness, a little, and never in its size", () => {
    const lights = Array.from({ length: 600 }, (_, frame) =>
      lightOf([shown(1, "lantern")], CONFIG.oilSeconds, frame / 60),
    );
    expect(new Set(lights.map((light) => light?.radius)).size).toBe(1);
    const flames = lights.map((light) => light?.flame ?? 0);
    expect(Math.max(...flames)).toBeLessThanOrEqual(1);
    expect(Math.min(...flames)).toBeGreaterThanOrEqual(1 - FLICKER);
    expect(Math.max(...flames) - Math.min(...flames)).toBeGreaterThan(FLICKER / 2);
  });
});
