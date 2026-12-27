import { describe, expect, it } from "vitest";
import { GLIDE_SECONDS, type Glide, glideTo, JUMP_TILES, placeOf } from "../../src/client/glide.ts";

const START = { x: 5, y: 5 };
const NEXT = { x: 5.4, y: 4.8 };

describe("a glide", () => {
  it("starts at the first place", () => {
    expect(placeOf(glideTo(undefined, START, 1))).toEqual(START);
  });

  it("goes to a new place bit by bit and stays there", () => {
    let glide = glideTo(glideTo(undefined, START, 0), NEXT, 0);
    expect(placeOf(glide)).toEqual(START);
    glide = glideTo(glide, NEXT, GLIDE_SECONDS / 2);
    expect(placeOf(glide).x).toBeCloseTo(5.2);
    expect(placeOf(glide).y).toBeCloseTo(4.9);
    glide = glideTo(glide, NEXT, GLIDE_SECONDS);
    expect(placeOf(glide).x).toBeCloseTo(NEXT.x);
    expect(placeOf(glide).y).toBeCloseTo(NEXT.y);
  });

  it("turns to a newer place from where it is, without a jump", () => {
    const half = glideTo(glideTo(glideTo(undefined, START, 0), NEXT, 0), NEXT, GLIDE_SECONDS / 2);
    expect(placeOf(glideTo(half, START, 0))).toEqual(placeOf(half));
  });

  it("moves evenly while new places arrive 20 times a second", () => {
    const [frame, framesForUpdate, tilesForUpdate] = [1 / 60, 3, 0.2];
    let glide: Glide | undefined;
    const places: number[] = [];
    for (let count = 0; count < 90; count++) {
      const x = Math.floor(count / framesForUpdate) * tilesForUpdate;
      glide = glideTo(glide, { x, y: 0 }, frame);
      places.push(placeOf(glide).x);
    }
    // The first second is for getting up to speed.
    const speeds = places.slice(1).map((x, index) => x - (places[index] ?? 0));
    for (const speed of speeds.slice(60)) {
      expect(speed).toBeCloseTo(tilesForUpdate / framesForUpdate);
    }
  });

  it("does not glide over a jump to the start of a new round", () => {
    const far = { x: START.x + JUMP_TILES + 0.1, y: START.y };
    expect(placeOf(glideTo(glideTo(undefined, START, 0), far, 0))).toEqual(far);
  });
});
