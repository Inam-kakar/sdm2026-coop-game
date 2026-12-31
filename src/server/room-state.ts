import { type SchemaType, schema, t } from "@colyseus/schema";
import type { Thing } from "../game/island.ts";
import { LOBBY, type Round } from "../game/round.ts";
import type { Game, Player } from "../game/state.ts";
import type { Seats } from "./seats.ts";

/** What the browsers see of one player. */
const PlayerState = schema({
  /** 1 to 4, for the name and the colour. */
  number: t.uint8(),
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

/** What the browsers see of one shard or oil can on the ground. */
const ThingState = schema({
  /** "shard" or "oil". */
  kind: t.string(),
  x: t.number(),
  y: t.number(),
});

/** What the browsers see of one place in the team. */
const SeatState = schema({
  /** 1 to 4. The player of the round has the same number. */
  number: t.uint8(),
  name: t.string(),
  /** Does the computer play here? */
  bot: t.boolean(),
});

/**
 * What the browsers see of the room. It is only a copy of the game and holds no rules.
 * Nothing on the server reads it back.
 */
export const RoomState = schema({
  /** "lobby", "playing" or "ended". In the lobby there is no round, so its numbers are 0. */
  phase: t.string().default(LOBBY.phase),
  /** The key of the seat that starts the round. */
  host: t.string().default(""),
  /** The team, also in the lobby. See Seat in src/server/seats.ts for the key. */
  seats: t.map(SeatState),
  /** How the round ended: the reason is "shards", "time" or "frozen". It is "" before the end. */
  won: t.boolean().default(false),
  reason: t.string().default(""),
  /** Numbers of the whole team for the end screen, 0 before the end. See Stats in src/game/round.ts. */
  seconds: t.number().default(0),
  freezes: t.number().default(0),
  rescues: t.number().default(0),
  timeLeft: t.number().default(0),
  oil: t.number().default(0),
  shardsDelivered: t.number().default(0),
  shardsNeeded: t.number().default(0),
  /** The rows of the map, one line for each. See Island in src/game/island.ts. Empty in the lobby. */
  ground: t.string().default(""),
  lighthouseX: t.number().default(0),
  lighthouseY: t.number().default(0),
  /** The players of the round by session id, so a browser finds its own player. */
  players: t.map(PlayerState),
  /** What lies on the ground, by the id of the thing. */
  things: t.map(ThingState),
});
export type RoomState = SchemaType<typeof RoomState>;

/**
 * Copies the map. It never changes during a round, so the room calls this once when a round starts
 * and never in a step. The map is one text, so it is also one change for the browsers.
 */
export function copyIsland(game: Game | null, state: RoomState) {
  state.ground = game?.island.ground.join("\n") ?? "";
  state.lighthouseX = game?.island.lighthouse.x ?? 0;
  state.lighthouseY = game?.island.lighthouse.y ?? 0;
}

/** Copies the team. A player without a name gets one from the number of the seat. */
export function copySeats({ list, host }: Seats, state: RoomState) {
  state.host = host;
  const keys = new Set(list.map(({ key }) => key));
  for (const key of [...state.seats.keys()]) {
    if (!keys.has(key)) state.seats.delete(key);
  }
  for (const [index, { key, name, bot }] of list.entries()) {
    const copy = state.seats.get(key) ?? new SeatState();
    copy.number = index + 1;
    copy.name = name || `Player ${copy.number}`;
    copy.bot = bot;
    if (!state.seats.has(key)) state.seats.set(key, copy);
  }
}

/** Copies the phase and the game. The numbers for the end screen come only at the end. */
export function copyRound(round: Round, state: RoomState) {
  const end = round.phase === "ended" ? round : null;
  state.phase = round.phase;
  state.won = end?.game.result?.won ?? false;
  state.reason = end?.game.result?.reason ?? "";
  state.seconds = end?.stats.seconds ?? 0;
  state.freezes = end?.stats.freezes ?? 0;
  state.rescues = end?.stats.rescues ?? 0;
  copyGame(round.phase === "lobby" ? null : round.game, state);
}

/** Copies everything that a step can change. In the lobby there is no game. */
export function copyGame(game: Game | null, state: RoomState) {
  state.timeLeft = game?.timeLeft ?? 0;
  state.oil = game?.oil ?? 0;
  state.shardsDelivered = game?.shardsDelivered ?? 0;
  state.shardsNeeded = game?.shardsNeeded ?? 0;

  const players = game?.players ?? [];
  const ids = new Set(players.map(({ id }) => id));
  for (const id of [...state.players.keys()]) {
    if (!ids.has(id)) state.players.delete(id);
  }
  for (const [index, player] of players.entries()) {
    const copy = state.players.get(player.id) ?? new PlayerState();
    copy.number = index + 1;
    copyPlayer(player, copy);
    // The copy needs all its values before the browsers hear of it.
    if (!state.players.has(player.id)) state.players.set(player.id, copy);
  }
  copyThings(game?.things ?? [], state);
}

/** Colyseus sends only values that are new, so things that stay where they are cost nothing. */
function copyThings(things: readonly Thing[], state: RoomState) {
  const ids = new Set(things.map(({ id }) => id));
  for (const id of [...state.things.keys()]) {
    if (!ids.has(id)) state.things.delete(id);
  }
  for (const { id, kind, position } of things) {
    const copy = state.things.get(id) ?? new ThingState();
    copy.kind = kind;
    copy.x = position.x;
    copy.y = position.y;
    if (!state.things.has(id)) state.things.set(id, copy);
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
