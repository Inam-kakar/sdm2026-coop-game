import { type SchemaType, schema, t } from "@colyseus/schema";
import type { Game, Player } from "../game/state.ts";

/** What the browsers see of one player. */
const PlayerState = schema({
  x: t.number(),
  y: t.number(),
  facingX: t.number(),
  facingY: t.number(),
  /** The item, or "" for empty hands. */
  carries: t.string(),
  warmth: t.number(),
  frozen: t.boolean(),
});
type PlayerState = SchemaType<typeof PlayerState>;

/**
 * What the browsers see of the room. It is only a copy of the game and holds no rules.
 * Nothing on the server reads it back.
 */
export const RoomState = schema({
  /** False while the room waits for more players. The numbers below are then 0. */
  playing: t.boolean().default(false),
  timeLeft: t.number().default(0),
  oil: t.number().default(0),
  shardsDelivered: t.number().default(0),
  shardsNeeded: t.number().default(0),
  /** The players of the round by session id, so a browser finds its own player. */
  players: t.map(PlayerState),
});
export type RoomState = SchemaType<typeof RoomState>;

/** Copies the game into the state. Without a game the room is waiting. */
export function copyGame(game: Game | null, state: RoomState) {
  state.playing = game !== null;
  state.timeLeft = game?.timeLeft ?? 0;
  state.oil = game?.oil ?? 0;
  state.shardsDelivered = game?.shardsDelivered ?? 0;
  state.shardsNeeded = game?.shardsNeeded ?? 0;

  const players = game?.players ?? [];
  const ids = new Set(players.map(({ id }) => id));
  for (const id of [...state.players.keys()]) {
    if (!ids.has(id)) state.players.delete(id);
  }
  for (const player of players) {
    const copy = state.players.get(player.id) ?? new PlayerState();
    copyPlayer(player, copy);
    // The copy needs all its values before the browsers hear of it.
    if (!state.players.has(player.id)) state.players.set(player.id, copy);
  }
}

function copyPlayer(player: Player, copy: PlayerState) {
  copy.x = player.position.x;
  copy.y = player.position.y;
  copy.facingX = player.facing.x;
  copy.facingY = player.facing.y;
  copy.carries = player.carries ?? "";
  copy.warmth = player.warmth;
  copy.frozen = player.frozen;
}
