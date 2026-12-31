import { CONFIG } from "./config.ts";
import type { Inputs } from "./input.ts";
import { createGame, type Game } from "./state.ts";
import { step } from "./step.ts";

/** Simple numbers of the whole team for the end screen. */
export interface Stats {
  /** How long the round took. */
  seconds: number;
  shardsDelivered: number;
  shardsNeeded: number;
  /** How often somebody froze. */
  freezes: number;
  /** How often somebody was thawed. */
  rescues: number;
}

/**
 * Where a team is. A lobby has no game at all, so nothing of the last round can stay behind.
 * The only way is lobby, playing, ended and back to the lobby.
 */
export type Round =
  | { phase: "lobby" }
  | { phase: "playing"; game: Game; stats: Stats }
  | { phase: "ended"; game: Game; stats: Stats };

/** What a room starts with. */
export const LOBBY: Round = { phase: "lobby" };

/** Starts a round on a new map. Another seed is another map. */
export function startRound(round: Round, seed: number, playerIds: readonly string[]): Round {
  if (round.phase !== "lobby") throw wrongPhase("start a round", round);
  const game = createGame(seed, playerIds);
  return { phase: "playing", game, stats: count({ freezes: 0, rescues: 0 }, game, game) };
}

/** Moves the round forward by some seconds. It ends when the rules have a result. */
export function playRound(round: Round, inputs: Inputs, seconds: number): Round {
  if (round.phase !== "playing") throw wrongPhase("play", round);
  const game = step(round.game, inputs, seconds);
  const stats = count(round.stats, round.game, game);
  return { phase: game.result ? "ended" : "playing", game, stats };
}

/** Somebody else goes on with a player, at the same place and with the same item. */
export function replacePlayer(round: Round, oldId: string, newId: string): Round {
  if (round.phase === "lobby") return round;
  const players = round.game.players.map((player) =>
    player.id === oldId ? { ...player, id: newId } : player,
  );
  return { ...round, game: { ...round.game, players } };
}

/** Lets the team play again. The numbers of the old round are gone. */
export function returnToLobby(round: Round): Round {
  if (round.phase !== "ended") throw wrongPhase("go back to the lobby", round);
  return LOBBY;
}

/** The numbers after a step. Players keep their place in the list, so before and after fit. */
function count(old: Pick<Stats, "freezes" | "rescues">, before: Game, after: Game): Stats {
  const changed = after.players.filter(
    ({ frozen }, index) => frozen !== before.players[index]?.frozen,
  );
  const freezes = changed.filter(({ frozen }) => frozen).length;
  return {
    seconds: CONFIG.roundSeconds - after.timeLeft,
    shardsDelivered: after.shardsDelivered,
    shardsNeeded: after.shardsNeeded,
    freezes: old.freezes + freezes,
    rescues: old.rescues + changed.length - freezes,
  };
}

function wrongPhase(wish: string, { phase }: Round): Error {
  return new Error(`Nobody can ${wish} in the phase ${phase}`);
}
