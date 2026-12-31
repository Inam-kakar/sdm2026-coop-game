import { randomInt } from "node:crypto";

/**
 * The capital letters without I and L (both look like 1), O and Q (both look like 0) and U
 * (looks like V). Friends read a code from a screen or hear it in a call.
 */
const LETTERS = "ABCDEFGHJKMNPRSTVWXYZ";
const CODE_LENGTH = 4;
/** How many different codes there are. */
export const CODE_COUNT = LETTERS.length ** CODE_LENGTH;

const CODE = new RegExp(`^[${LETTERS}]{${CODE_LENGTH}}$`);

/** Gives every room its own code. */
export class RoomCodes {
  readonly #used = new Set<string>();

  /** Where the search for a free code starts, from 0 to CODE_COUNT - 1. A test can replace it. */
  random = () => randomInt(CODE_COUNT);

  /**
   * Finds a free code and reserves it. A room that already has a free code keeps it.
   * Nothing here waits, so no other room can take the same code between the look and the
   * reservation.
   */
  reserve(roomId: string): string {
    const code = CODE.test(roomId) && !this.#used.has(roomId) ? roomId : this.#findFree();
    this.#used.add(code);
    return code;
  }

  /** The code is free for another room again. Any other text changes nothing. */
  release(code: string) {
    this.#used.delete(code);
  }

  /** Tries the codes one after the other from a random start, so it ends after one tour. */
  #findFree(): string {
    const start = this.random();
    for (let tries = 0; tries < CODE_COUNT; tries++) {
      const code = toCode(start + tries);
      if (!this.#used.has(code)) return code;
    }
    throw new Error("Every room code is in use. Try again when a room has closed.");
  }
}

/** The codes of this server. */
export const roomCodes = new RoomCodes();

/**
 * Writes the number with letters as digits: 0 is AAAA, 1 is AAAB and so on. Only the last four
 * letters count, so AAAA comes again after ZZZZ.
 */
function toCode(number: number): string {
  let code = "";
  for (let rest = number; code.length < CODE_LENGTH; rest = Math.floor(rest / LETTERS.length)) {
    code = LETTERS.charAt(rest % LETTERS.length) + code;
  }
  return code;
}
