import { type Memory, think } from "../game/bots/bot.ts";
import type { Game } from "../game/state.ts";
import type { Input } from "../game/step.ts";
import { toInput } from "./player-input.ts";

/** Lets the bots of one room think. All that comes out is an input, like the one of a person. */
export class Bots {
  readonly #memories = new Map<string, Memory>();

  /** The inputs of the bots with these ids for the next step. */
  inputs(game: Game, ids: readonly string[]): [id: string, input: Input][] {
    return ids.map((id) => {
      // A copy, so a bot can't change the game, not even by mistake.
      const { input, memory } = think(structuredClone(game), id, this.#memories.get(id) ?? null);
      this.#memories.set(id, memory);
      return [id, toInput({ ...input.move, act: input.act })];
    });
  }

  /** A new round has a new map, so nothing of the old one helps. */
  forget() {
    this.#memories.clear();
  }
}
