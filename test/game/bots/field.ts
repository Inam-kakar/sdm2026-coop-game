// Helpers for the tests of the bots: a field without rocks, and a loop that lets bots play on it.

import { type Memory, think } from "../../../src/game/bots/bot.ts";
import { CONFIG } from "../../../src/game/config.ts";
import type { Thing } from "../../../src/game/island.ts";
import { lightRadius } from "../../../src/game/light.ts";
import { createGame, type Game, type Player, type Vector } from "../../../src/game/state.ts";
import { type Input, step } from "../../../src/game/step.ts";

/** The time of one step on the server. */
const TICK = 1 / 30;
export const FULL = lightRadius(CONFIG.oilSeconds);
const FIELD = Array.from({ length: CONFIG.mapSize }, () => ".".repeat(CONFIG.mapSize));
const MIDDLE = CONFIG.mapSize / 2 + 0.5;

export const distance = (a: Vector, b: Vector) => Math.hypot(a.x - b.x, a.y - b.y);
/** A place on the middle line of the map, some tiles to the right of the carrier. */
export const right = (tiles: number): Vector => ({ x: MIDDLE + tiles, y: MIDDLE });
export const shard = (id: string, position: Vector): Thing => ({ id, kind: "shard", position });
export const can = (id: string, position: Vector): Thing => ({ id, kind: "oil", position });

/** Free ground everywhere. The lantern is in the middle, and the lighthouse is 4 tiles above it. */
export function gameOf(gatherers: Record<string, Partial<Player>>, things: Thing[]): Game {
  const game = createGame(1, ["lamp", ...Object.keys(gatherers)]);
  game.island = { ground: FIELD, lighthouse: { x: MIDDLE, y: MIDDLE - 4 } };
  game.things = things;
  for (const player of game.players) {
    player.position = right(0);
    player.carries = player.id === "lamp" ? "lantern" : null;
    Object.assign(player, gatherers[player.id]);
  }
  return game;
}

export function playerOf(game: Game, id: string): Player {
  const player = game.players.find((each) => each.id === id);
  if (!player) throw new Error(`There is no player ${id}`);
  return player;
}

/** Bots play with the real rules until the time is over or the test has seen enough. */
export function play(
  start: Game,
  bots: readonly string[],
  seconds: number,
  isEnough = (_: Game) => false,
  tick = TICK,
): Game {
  const memory = new Map<string, Memory>();
  let game = start;
  for (let time = 0; time < seconds && !isEnough(game); time += tick) {
    const inputs = new Map<string, Input>();
    for (const id of bots) {
      const thought = think(game, id, memory.get(id) ?? null);
      memory.set(id, thought.memory);
      inputs.set(id, thought.input);
    }
    game = step(game, inputs, tick);
  }
  return game;
}

export const inputOf = (game: Game, id: string) => think(game, id, null).input;
export const STILL: Input = { move: { x: 0, y: 0 }, act: false };
