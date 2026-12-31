import { Client, ErrorCode, type Room } from "@colyseus/sdk";
import { FULL, RUNNING } from "../server/refusals.ts";
import type { RoomState } from "../server/room-state.ts";

export type GameConnection = Room<unknown, RoomState>;

/** Reads the code of the room out of the address, for example from "?room=ABCD". */
export function roomCode(search: string): string | null {
  const code = new URLSearchParams(search).get("room")?.trim().toUpperCase();
  return code || null;
}

/** What the player chose on the start screen. */
export interface Wish {
  /** May be empty. */
  name: string;
  /** The code of a friend's room, or null for a new room. */
  code: string | null;
}

/** Joins the room with this code. Without a code it opens a new one. */
export function joinRoom({ name, code }: Wish): Promise<GameConnection> {
  // The same server sends the page and runs the game.
  const client = new Client(window.location.origin);
  return code
    ? client.joinById<RoomState>(code, { name })
    : client.create<RoomState>("lantern", { name });
}

/** These answers have a text for players: too many tries, a full room and a running round. */
const WITH_REASON: readonly unknown[] = [429, FULL.code, RUNNING.code];

/** Says in plain words why joining failed. */
export function joinProblem(error: unknown, code: string | null): string {
  if (error instanceof Error && "code" in error) {
    if (WITH_REASON.includes(error.code)) return error.message;
    const noSuchRoom = error.code === ErrorCode.MATCHMAKE_INVALID_ROOM_ID;
    if (code && noSuchRoom) return `There is no room with the code ${code}.`;
  }
  return "The game server does not answer. Try again in a moment.";
}
