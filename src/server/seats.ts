import { CONFIG } from "../game/config.ts";

/** Names stay short, so they fit over a player on the screen. */
export const LONGEST_NAME = 16;

export interface Seat {
  /** Who sits here. For a person it is the session id, for a bot it is "bot-1" and so on. */
  key: string;
  name: string;
  bot: boolean;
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
    return this.#seats.find(({ key, bot }) => !bot && !this.#gone.has(key))?.key ?? "";
  }

  get full(): boolean {
    return this.#seats.length >= CONFIG.maxPlayers;
  }

  add(key: string, name: unknown) {
    this.#seats.push({ key, name: cleanName(name), bot: false });
  }

  /** Puts a bot on a free seat. It gets the lowest number that no other bot has. */
  addBot() {
    if (this.full) return;
    let number = 1;
    while (this.#seats.some(({ key }) => key === `bot-${number}`)) number++;
    this.#seats.push({ key: `bot-${number}`, name: `Bot ${number}`, bot: true });
  }

  /** Gives the seat of the newest bot to a person. Returns the key of that bot, or null without one. */
  replaceBot(key: string, name: unknown): string | null {
    const index = this.#seats.findLastIndex(({ bot }) => bot);
    const old = this.#seats[index];
    if (!old) return null;
    this.#seats[index] = { key, name: cleanName(name), bot: false };
    return old.key;
  }

  /** Takes this bot away. A key of a person changes nothing, so nobody can be thrown out. */
  removeBot(key: unknown) {
    this.#seats = this.#seats.filter((seat) => !(seat.bot && seat.key === key));
  }

  /** Frees the seat. This is only right in the lobby. */
  remove(key: string) {
    this.#seats = this.#seats.filter((seat) => seat.key !== key);
  }

  /** The person is gone, but the seat stays until the round is over. */
  leave(key: string) {
    this.#gone.add(key);
  }

  /** The round is over, so the seats of everybody who left are free again. */
  freeGone() {
    this.#seats = this.#seats.filter(({ key }) => !this.#gone.has(key));
    this.#gone.clear();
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
