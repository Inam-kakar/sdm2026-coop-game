import { CONFIG } from "../game/config.ts";
import type { RoomState } from "../server/room-state.ts";

/** In tiles. About as far as a player sees to the nearer side of the window. */
const NEAR = 6;

/** What a hint needs to know about one moment of the round, for the own player. */
export interface Moment {
  x: number;
  y: number;
  carries: string;
  warmth: number;
  frozen: boolean;
  /** Is another player frozen? */
  friendFrozen: boolean;
  /** Is a shard or an oil can so near that the player can see it? */
  thingNear: boolean;
  shardsDelivered: number;
  oil: number;
}

/** Reads the moment out of the state of the server, or null when the player is in no round. */
export function momentOf(
  {
    players,
    things,
    shardsDelivered,
    oil,
  }: Pick<RoomState, "players" | "things" | "shardsDelivered" | "oil">,
  own: string,
): Moment | null {
  const player = players.get(own);
  if (!player) return null;
  const { x, y, carries, warmth, frozen } = player;
  return {
    x,
    y,
    carries,
    warmth,
    frozen,
    friendFrozen: [...players.entries()].some(([id, { frozen }]) => id !== own && frozen),
    thingNear: [...things.values()].some((thing) => Math.hypot(thing.x - x, thing.y - y) < NEAR),
    shardsDelivered,
    oil,
  };
}

interface Hint {
  id: string;
  text: string;
  /** Does it help now? */
  fits(now: Moment): boolean;
  /** Did the player do it between two moments? */
  done(before: Moment, now: Moment): boolean;
}

/** The most important one comes first, because only one is shown at a time. */
const HINTS: readonly Hint[] = [
  {
    id: "frozen",
    text: "You are frozen. The one with the lantern can thaw you.",
    fits: (now) => now.frozen,
    done: (before, now) => before.frozen && !now.frozen,
  },
  {
    id: "thaw",
    text: "A friend is frozen. Stand beside them with the lantern.",
    fits: (now) => now.carries === "lantern" && now.friendFrozen,
    done: (before, now) => now.carries === "lantern" && before.friendFrozen && !now.friendFrozen,
  },
  {
    id: "cold",
    text: "You are getting cold. Go back into the light.",
    fits: (now) => now.warmth < CONFIG.warmthSeconds / 2,
    done: (before, now) => now.warmth > before.warmth && !before.frozen,
  },
  {
    id: "walk",
    text: "Walk with W, A, S, D or with the arrow keys.",
    fits: () => true,
    done: (before, now) => before.x !== now.x || before.y !== now.y,
  },
  {
    id: "lantern",
    text: "You carry the lantern. Light the way for the others. E or Space beside a friend hands it over.",
    fits: (now) => now.carries === "lantern",
    done: (before, now) => before.carries === "lantern" && now.carries !== "lantern",
  },
  {
    id: "shard",
    text: "Bring the shard to the lighthouse.",
    fits: (now) => now.carries === "shard",
    done: (before, now) =>
      before.carries === "shard" && now.shardsDelivered > before.shardsDelivered,
  },
  {
    id: "oil",
    text: "Bring the oil to the one with the lantern.",
    fits: (now) => now.carries === "oil",
    done: (before, now) => before.carries === "oil" && now.oil > before.oil,
  },
  {
    id: "pick",
    text: "Pick up a shard or an oil can with E or Space.",
    fits: (now) => now.carries === "" && now.thingNear,
    done: (before, now) => before.carries === "" && ["shard", "oil"].includes(now.carries),
  },
];

/** Remembers what the player already knows. It gets the ids that were done in earlier rounds. */
export class Hints {
  readonly #known: Set<string>;
  #before: Moment | null = null;

  constructor(known: Iterable<string>) {
    this.#known = new Set(known);
  }

  /** The ids of the hints that never come again. */
  get known(): string[] {
    return [...this.#known];
  }

  /** The hint for this moment, or "" when there is none. */
  next(now: Moment): string {
    const before = this.#before;
    this.#before = now;
    if (before) {
      for (const { id, done } of HINTS) if (done(before, now)) this.#known.add(id);
    }
    return HINTS.find(({ id, fits }) => !this.#known.has(id) && fits(now))?.text ?? "";
  }

  /** A new round puts everybody somewhere else. That is nothing the player did. */
  startRound() {
    this.#before = null;
  }

  /** The player wants no more hints. */
  turnOff() {
    for (const { id } of HINTS) this.#known.add(id);
  }
}
