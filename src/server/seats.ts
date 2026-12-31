/** Names stay short, so they fit over a player on the screen. */
export const LONGEST_NAME = 16;

export interface Seat {
  /** Who sits here. For a person it is the session id. */
  key: string;
  name: string;
}

/** Who belongs to the team, in the order in which they came. The first person is the host. */
export class Seats {
  #seats: Seat[] = [];
  /** People who left during a round. Their player is still in it, so the seat stays too. */
  readonly #gone = new Set<string>();

  get list(): readonly Seat[] {
    return this.#seats;
  }

  /** The key of the one who starts the round, or "" when nobody is here. */
  get host(): string {
    return this.#seats.find(({ key }) => !this.#gone.has(key))?.key ?? "";
  }

  add(key: string, name: unknown) {
    this.#seats.push({ key, name: cleanName(name) });
  }

  /** Frees the seat. This is only right in the lobby. */
  remove(key: string) {
    this.#seats = this.#seats.filter((seat) => seat.key !== key);
  }

  /** The person is gone, but the seat stays until the round is over. */
  leave(key: string) {
    this.#gone.add(key);
  }
}

/**
 * Makes one short line out of whatever a client sent. Signs that nobody can see go away, because
 * they can hide a name or turn it around. Empty means that the player has no name.
 */
export function cleanName(name: unknown): string {
  if (typeof name !== "string") return "";
  const line = name.replace(/\s+/g, " ").replace(/\p{C}/gu, "").trim();
  // Array.from counts an emoji as one sign and never cuts it into halves.
  return Array.from(line).slice(0, LONGEST_NAME).join("").trim();
}
