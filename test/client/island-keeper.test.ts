import { describe, expect, it, vi } from "vitest";
import { CALM_TIME, keepIsland } from "../../src/client/island-keeper.ts";

describe("keepIsland", () => {
  function start() {
    const drawIsland = vi.fn((ground: string, scale: number) => `${ground} at ${scale}`);
    const islandFor = keepIsland(drawIsland);
    islandFor("A", 10, 0);
    return { drawIsland, islandFor };
  }

  it("draws the first island at once and only once", () => {
    const { drawIsland, islandFor } = start();
    expect(islandFor("A", 10, 5000)).toMatchObject({ picture: "A at 10", scale: 10 });
    expect(drawIsland).toHaveBeenCalledTimes(1);
  });

  it("keeps the old picture while the size changes and draws the sharp one once at the end", () => {
    const { drawIsland, islandFor } = start();
    let time = 1000;
    for (let scale = 11; scale <= 40; scale++) {
      time += 16;
      expect(islandFor("A", scale, time)).toMatchObject({ picture: "A at 10", scale: 10 });
    }
    expect(islandFor("A", 40, time + CALM_TIME - 1).scale).toBe(10);
    expect(drawIsland).toHaveBeenCalledTimes(1);

    expect(islandFor("A", 40, time + CALM_TIME)).toMatchObject({ picture: "A at 40", scale: 40 });
    islandFor("A", 40, time + 2 * CALM_TIME);
    expect(drawIsland).toHaveBeenCalledTimes(2);
  });

  it("draws nothing anew when the size comes back", () => {
    const { drawIsland, islandFor } = start();
    islandFor("A", 11, 1000);
    islandFor("A", 10, 1016);
    islandFor("A", 10, 9000);
    expect(drawIsland).toHaveBeenCalledTimes(1);
  });

  it("shows a new island at once, also while the size changes", () => {
    const { islandFor } = start();
    islandFor("A", 11, 1000);
    expect(islandFor("B", 12, 1016)).toMatchObject({ picture: "B at 12", scale: 12 });
  });
});
