import { expect, it } from "vitest";
import { colourOf, nameOf } from "../../src/client/draw-players.ts";
import { CONFIG } from "../../src/game/config.ts";

const NUMBERS = Array.from({ length: CONFIG.maxPlayers }, (_, index) => index + 1);

it("gives every player a colour of their own", () => {
  expect(new Set(NUMBERS.map(colourOf)).size).toBe(CONFIG.maxPlayers);
});

it("names the players by number and marks the own one", () => {
  const player = { number: 2, position: { x: 0, y: 0 }, facing: { x: 1, y: 0 }, carries: "" };
  expect(nameOf({ ...player, own: false })).toBe("Player 2");
  expect(nameOf({ ...player, own: true })).toBe("Player 2 (you)");
});
