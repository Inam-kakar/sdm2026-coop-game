import { CONFIG } from "./config.ts";
import { createIsland, type Island, placeThings, startPlace, type Thing } from "./island.ts";
import { createRandom } from "./random.ts";

/** The one who carries the lantern lights the way. Everyone else is a gatherer. */
export type Item = "lantern" | "shard" | "oil";

export interface Vector {
  x: number;
  y: number;
}

export interface Player {
  id: string;
  position: Vector;
  /** Where the player looks, always with length 1. */
  facing: Vector;
  carries: Item | null;
  /** For how many seconds the carrier has been thawing this player. */
  thaw: number;
  /** Seconds until the player freezes in the dark. */
  warmth: number;
  frozen: boolean;
  /** Was the action key down in the step before? A press counts only once, however long it is. */
  acting: boolean;
}

/** How a round ended, for everybody together. */
export interface Result {
  won: boolean;
  /** Enough shards, no time left, or nobody left who can gather. */
  reason: "shards" | "time" | "frozen";
}

/** Everything about a running round. It is plain data, so it can be copied and compared. */
export interface Game {
  timeLeft: number;
  /** Seconds until the lantern is empty. */
  oil: number;
  shardsDelivered: number;
  shardsNeeded: number;
  island: Island;
  /** What lies on the ground. */
  things: Thing[];
  /** The number for the id of the next thing that lands on the ground, so no id comes twice. */
  nextThing: number;
  /** For every used can the seconds until a new one appears. */
  newCans: number[];
  /** Decides where the next new can appears. It changes with every can. */
  seed: number;
  players: Player[];
  /** Seconds until the lantern can be handed over again. */
  handOverWait: number;
  /** For how many seconds all gatherers have been frozen together. */
  frozenSeconds: number;
  /** Null while the round is running. */
  result: Result | null;
}

/** The start of a round. The same seed and players always give the same round. */
export function createGame(seed: number, playerIds: readonly string[]): Game {
  const shardsNeeded = shardsFor(playerIds.length);
  if (new Set(playerIds).size !== playerIds.length) throw new Error("Two players have the same id");

  const random = createRandom(seed);
  const carrier = Math.floor(random() * playerIds.length);
  const island = createIsland(random);
  const things = placeThings(island, shardsNeeded + CONFIG.extraShards, random);
  return {
    timeLeft: CONFIG.roundSeconds,
    oil: CONFIG.oilSeconds,
    shardsDelivered: 0,
    shardsNeeded,
    island,
    things,
    nextThing: things.length + 1,
    newCans: [],
    seed: Math.floor(random() * 2 ** 32),
    players: playerIds.map((id, index) => ({
      id,
      position: startPlace(island, index),
      facing: { x: 0, y: 1 },
      carries: index === carrier ? "lantern" : null,
      thaw: 0,
      warmth: CONFIG.warmthSeconds,
      frozen: false,
      acting: false,
    })),
    handOverWait: 0,
    frozenSeconds: 0,
    result: null,
  };
}

function shardsFor(players: number): number {
  const { shardsToWin, minPlayers, maxPlayers } = CONFIG;
  if (players === 2 || players === 3 || players === 4) return shardsToWin[players];
  throw new Error(`A round needs ${minPlayers} to ${maxPlayers} players, not ${players}`);
}
