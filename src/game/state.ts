import { CONFIG } from "./config.ts";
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
  /** Seconds until the player freezes in the dark. */
  warmth: number;
  frozen: boolean;
}

/** Everything about a running round. It is plain data, so it can be copied and compared. */
export interface Game {
  timeLeft: number;
  /** Seconds until the lantern is empty. */
  oil: number;
  shardsDelivered: number;
  shardsNeeded: number;
  players: Player[];
}

/** The start of a round. The same seed and players always give the same round. */
export function createGame(seed: number, playerIds: readonly string[]): Game {
  const shardsNeeded = shardsFor(playerIds.length);
  if (new Set(playerIds).size !== playerIds.length) throw new Error("Two players have the same id");

  const random = createRandom(seed);
  const carrier = Math.floor(random() * playerIds.length);
  return {
    timeLeft: CONFIG.roundSeconds,
    oil: CONFIG.oilSeconds,
    shardsDelivered: 0,
    shardsNeeded,
    players: playerIds.map((id, index) => ({
      id,
      position: { x: 0, y: 0 },
      facing: { x: 0, y: 1 },
      carries: index === carrier ? "lantern" : null,
      warmth: CONFIG.warmthSeconds,
      frozen: false,
    })),
  };
}

function shardsFor(players: number): number {
  const { shardsToWin, minPlayers, maxPlayers } = CONFIG;
  if (players === 2 || players === 3 || players === 4) return shardsToWin[players];
  throw new Error(`A round needs ${minPlayers} to ${maxPlayers} players, not ${players}`);
}
