import { expect, it } from "vitest";
import { glowOf } from "../../src/client/draw-island.ts";
import { CONFIG } from "../../src/game/config.ts";

it.each(Object.values(CONFIG.shardsToWin))(
  "makes the lighthouse brighter with each of %i shards",
  (needed) => {
    const glows = Array.from({ length: needed + 1 }, (_, shards) => glowOf(shards / needed));
    for (const [index, glow] of glows.slice(1).entries()) {
      expect(glow.radius).toBeGreaterThan(glows[index]?.radius ?? 0);
      expect(glow.strength).toBeGreaterThan(glows[index]?.strength ?? 0);
    }
  },
);

it("stops at the full glow when the team delivers more than it needs", () => {
  expect(glowOf(1.5)).toEqual(glowOf(1));
  expect(glowOf(1).strength).toBeLessThanOrEqual(1);
});
