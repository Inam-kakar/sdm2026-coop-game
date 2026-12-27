import { describe, expect, it } from "vitest";
import { canvasSize, toCanvas, viewOn } from "../../src/client/view.ts";

describe("canvasSize", () => {
  it("has one pixel for each pixel of the screen", () => {
    const page = { width: 1001, height: 700 };
    expect(canvasSize(page, 1)).toEqual({ width: 1001, height: 700 });
    expect(canvasSize(page, 2)).toEqual({ width: 2002, height: 1400 });
    // A browser zoom of 125 percent. A canvas can only have whole pixels.
    expect(canvasSize(page, 1.25)).toEqual({ width: 1251, height: 875 });
  });

  it("is never empty", () => {
    expect(canvasSize({ width: 0, height: 0 }, 2)).toEqual({ width: 1, height: 1 });
  });
});

describe("viewOn", () => {
  it("moves the map by whole pixels, so the picture of the island stays sharp", () => {
    const { shift } = viewOn({ x: 10.123, y: 20.456 }, { width: 1251, height: 875 });
    expect(shift).toEqual({ x: Math.round(shift.x), y: Math.round(shift.y) });
  });

  const player = { x: 12.5, y: 30 };

  it.each([
    ["wide", { width: 1600, height: 800 }],
    ["high", { width: 400, height: 900 }],
    ["tiny", { width: 1, height: 1 }],
  ])("shows the player in the middle of a %s window", (_name, canvas) => {
    const { x, y } = toCanvas(player, viewOn(player, canvas));
    // Half a pixel may be missing, because the map only moves by whole pixels.
    expect(Math.abs(x - canvas.width / 2)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(y - canvas.height / 2)).toBeLessThanOrEqual(0.5);
  });

  it("shows 20 tiles on the shorter side", () => {
    const wide = viewOn(player, { width: 1600, height: 800 });
    expect(toCanvas({ x: 0, y: player.y - 10 }, wide).y).toBeCloseTo(0);
    expect(toCanvas({ x: 0, y: player.y + 10 }, wide).y).toBeCloseTo(800);
    const high = viewOn(player, { width: 400, height: 900 });
    expect(toCanvas({ x: player.x - 10, y: 0 }, high).x).toBeCloseTo(0);
    expect(toCanvas({ x: player.x + 10, y: 0 }, high).x).toBeCloseTo(400);
  });

  it("moves the map to the left when the player goes right", () => {
    const canvas = { width: 800, height: 800 };
    const tree = { x: 14, y: 30 };
    const before = toCanvas(tree, viewOn(player, canvas));
    const after = toCanvas(tree, viewOn({ x: player.x + 1, y: player.y }, canvas));
    expect(after.x - before.x).toBeCloseTo(-40);
    expect(after.y - before.y).toBeCloseTo(0);
  });
});
