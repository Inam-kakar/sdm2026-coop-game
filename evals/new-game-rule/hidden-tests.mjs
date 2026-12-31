// The hidden tests for the rule in task.md. The check puts them into test/hidden/ of the copy, so
// the paths below fit there too. They read the number from the config, because the check changes it.
import { expect, it } from "vitest";
import { CONFIG } from "../../src/game/config.ts";
import { createGame } from "../../src/game/state.ts";
import { step } from "../../src/game/step.ts";

// The real game has no such number, so the type check of this repository must not look.
const SECONDS = /** @type {any} */ (CONFIG).sleepSeconds;
const NO_KEY = { move: { x: 0, y: 0 }, act: false };
const WALK = { move: { x: 1, y: 0 }, act: false };
const ACT = { move: { x: 0, y: 0 }, act: true };

/**
 * Everybody stands in the light of the lantern, so no other rule freezes them. Player b has it.
 * @returns {any}
 */
function start() {
  const game = createGame(1, ["a", "b", "c"]);
  for (const player of game.players) {
    player.carries = player.id === "b" ? "lantern" : null;
    player.position = { ...(game.players[0]?.position ?? player.position) };
  }
  return game;
}

/**
 * @param {any} game
 * @param {number} seconds
 * @param {typeof NO_KEY} [input] of player a. The others have no input at all.
 * @returns {any}
 */
const wait = (game, seconds, input = NO_KEY) => step(game, new Map([["a", input]]), seconds);

/** @param {any} game */
const sleepers = (game) =>
  game.players
    .filter((/** @type {any} */ { asleep }) => asleep !== false)
    .map((/** @type {any} */ { id, asleep }) => `${id} ${asleep}`);

const ALL = ["a true", "b true", "c true"];

it("the number is in the config", () => {
  expect(SECONDS).toBeGreaterThan(0);
});

it("everybody is awake at the start and just before the time is over", () => {
  expect(sleepers(start())).toEqual([]);
  expect(sleepers(wait(start(), 0))).toEqual([]);
  expect(sleepers(wait(start(), SECONDS - 0.5))).toEqual([]);
});

it("everybody sleeps when the time is over, with one long step or with many short ones", () => {
  expect(sleepers(wait(start(), SECONDS))).toEqual(ALL);
  expect(sleepers(wait(start(), SECONDS + 5))).toEqual(ALL);
  let game = start();
  for (let time = 0.5; time < SECONDS; time += 0.5) {
    game = wait(game, 0.5);
    expect(sleepers(game)).toEqual([]);
  }
  expect(sleepers(wait(game, 0.5))).toEqual(ALL);
});

it.each([
  ["a direction", WALK],
  ["the action key", ACT],
])("%s keeps a player awake and wakes only this player up", (_name, input) => {
  expect(sleepers(wait(start(), SECONDS, input))).toEqual(["b true", "c true"]);
  const awake = wait(wait(start(), SECONDS), 0.5, input);
  expect(sleepers(awake)).toEqual(["b true", "c true"]);
  expect(sleepers(wait(awake, SECONDS - 0.5))).toEqual(["b true", "c true"]);
  expect(sleepers(wait(awake, SECONDS))).toEqual(ALL);
});

it("a frozen player never sleeps, and the time starts again when the player is free", () => {
  let game = wait(start(), SECONDS);
  const [a] = game.players;
  const place = a.position;
  a.frozen = true;
  // Far away from the others, so nobody can thaw this player.
  a.position = { x: 0.5, y: 0.5 };
  game = wait(game, 0.5);
  expect(sleepers(game)).toEqual(["b true", "c true"]);
  game = wait(game, SECONDS);
  expect(sleepers(game)).toEqual(["b true", "c true"]);

  Object.assign(game.players[0], { frozen: false, position: place, warmth: CONFIG.warmthSeconds });
  expect(sleepers(wait(game, SECONDS - 0.5))).toEqual(["b true", "c true"]);
  expect(sleepers(wait(game, SECONDS))).toEqual(ALL);
});
