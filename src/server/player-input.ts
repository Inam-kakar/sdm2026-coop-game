import { type SchemaType, schema, t } from "@colyseus/schema";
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

/** Turns the message into the input of the rules. */
export function toInput({ x, y, act }: PlayerInput): Input {
  return { move: { x, y }, act };
}
