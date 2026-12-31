import { describe, expect, it } from "vitest";
import { drawCarried, drawThing } from "../../src/client/draw-things.ts";

/** Writes down what is drawn, without the colours. A test has no real canvas. */
function shapeOf(paint: (context: CanvasRenderingContext2D) => void): string[] {
  const calls: string[] = [];
  const context = new Proxy(
    {},
    {
      get:
        (_, name) =>
        (...values: unknown[]) =>
          calls.push(`${String(name)} ${values.join(" ")}`),
      set: () => true,
    },
  );
  paint(context as CanvasRenderingContext2D);
  return calls;
}

const PLACE = { x: 3, y: 4 };
const onGround = (kind: string) =>
  shapeOf((context) => drawThing(context, { kind, position: PLACE }));
const inHand = (kind: string) => shapeOf((context) => drawCarried(context, PLACE, kind));

describe("things", () => {
  it("have different shapes, not only different colours", () => {
    const shapes = ["shard", "oil", "lantern"].map((kind) => onGround(kind).join());
    expect(new Set(shapes).size).toBe(3);
  });

  it("are drawn where they lie", () => {
    expect(onGround("shard")).toContain("translate 3 4");
  });

  it.each(["shard", "oil", "lantern"])("show a %s on the player who carries it", (kind) => {
    expect(inHand(kind)).toContain("fill ");
  });

  it("show nothing for empty hands", () => {
    expect(inHand("")).not.toContain("fill ");
    expect(onGround("")).toEqual([]);
  });
});
