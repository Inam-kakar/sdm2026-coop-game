import { describe, expect, it } from "vitest";
import { PlayerInput, toInput } from "../../src/server/player-input.ts";

const length = ({ x, y }: { x: number; y: number }) => Math.hypot(x, y);

describe("the input of a player", () => {
  it("keeps a clean message as it is", () => {
    const message = new PlayerInput();
    Object.assign(message, { x: -1, y: 0, act: true });
    expect(toInput(message)).toEqual({ move: { x: -1, y: 0 }, act: true });
  });

  it("allows a direction that is shorter than 1", () => {
    expect(toInput({ x: 0.3, y: -0.4, act: false }).move).toEqual({ x: 0.3, y: -0.4 });
  });

  it.each([
    { x: 2, y: 0 },
    { x: 1, y: 1 },
    { x: -127, y: 3 },
    { x: 3e38, y: -3e38 },
  ])("shortens $x, $y to the length 1 and keeps the direction", ({ x, y }) => {
    const { move } = toInput({ x, y, act: false });
    expect(length(move)).toBeCloseTo(1, 10);
    expect(Math.atan2(move.y, move.x)).toBeCloseTo(Math.atan2(y, x), 10);
  });

  it.each([
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    undefined,
    null,
    "1",
    {},
  ])("reads the direction %s as 0 and keeps the rest", (bad) => {
    expect(toInput({ x: bad, y: 1, act: true })).toEqual({ move: { x: 0, y: 1 }, act: true });
    expect(toInput({ x: 1, y: bad, act: true })).toEqual({ move: { x: 1, y: 0 }, act: true });
  });

  it.each([undefined, null, 1, "true", {}])("reads the action %s as false", (bad) => {
    expect(toInput({ x: 0, y: 0, act: bad }).act).toBe(false);
  });

  it("reads an empty message as standing still", () => {
    expect(toInput({})).toEqual({ move: { x: 0, y: 0 }, act: false });
  });
});
