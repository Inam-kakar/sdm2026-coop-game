import type { Input } from "../input.ts";
import type { Game } from "../state.ts";

/** What a bot remembers from one step to the next. Only the bot itself knows what it means. */
export type Memory = object | null;

/**
 * Decides what the bot with this id does now, like a person who looks at the screen and presses
 * keys. The memory is null in the first step of a round. This bot knows nothing yet and stands still.
 */
export function think(_game: Game, _id: string, memory: Memory): { input: Input; memory: Memory } {
  return { input: { move: { x: 0, y: 0 }, act: false }, memory };
}
