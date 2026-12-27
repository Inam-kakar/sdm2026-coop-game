import { expect, it } from "vitest";
import { PlayerInput, toInput } from "../../src/server/player-input.ts";

it("turns a message into the input of the rules", () => {
  const message = new PlayerInput();
  Object.assign(message, { x: -1, y: 0.5, act: true });
  expect(toInput(message)).toEqual({ move: { x: -1, y: 0.5 }, act: true });
});
