import { type SchemaType, schema, t } from "@colyseus/schema";
import type { Vector } from "../game/state.ts";
import type { Input } from "../game/step.ts";

/**
 * What a browser or a bot sends. It holds no player id on purpose: the room knows the sender
 * from the connection, so nobody can play for somebody else.
 */
export const PlayerInput = schema({
  x: t.float32(),
  y: t.float32(),
  /** Is the action key down? */
  act: t.boolean(),
});
export type PlayerInput = SchemaType<typeof PlayerInput>;

/**
 * Turns what a client sent into clean input for the rules. The option "sanitize" of Colyseus is not
 * enough here: it is skipped when a message breaks in the middle, but the first half stays.
 */
export function toInput({ x, y, act }: Unchecked): Input {
  return { move: shorten(finite(x), finite(y)), act: act === true };
}

/** The fields of a message before anybody checked them. */
type Unchecked = { readonly [field in "x" | "y" | "act"]?: unknown };

function finite(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

/** A direction longer than 1 gets the length 1, so nobody runs faster than a key allows. */
function shorten(x: number, y: number): Vector {
  const length = Math.hypot(x, y);
  return length > 1 ? { x: x / length, y: y / length } : { x, y };
}
