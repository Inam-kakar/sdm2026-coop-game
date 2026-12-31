import { CONFIG } from "../config.ts";
import type { Inputs } from "../input.ts";
import type { Game, Result } from "../state.ts";

/** The team wins or loses together. The reason is stored, so the screen can show it. */
export function endRound(game: Game, _inputs: Inputs, seconds: number) {
  const gatherers = game.players.filter(({ carries }) => carries !== "lantern");
  const allFrozen = gatherers.length > 0 && gatherers.every(({ frozen }) => frozen);
  // passTime runs after this rule, so timeLeft is still the time before the step.
  const untilTimeOver = game.timeLeft;
  const untilFrozen = allFrozen
    ? CONFIG.allFrozenSeconds - game.frozenSeconds
    : Number.POSITIVE_INFINITY;

  game.frozenSeconds = allFrozen ? game.frozenSeconds + seconds : 0;
  game.result = resultOf(game, seconds, untilTimeOver, untilFrozen);
}

function resultOf(
  game: Game,
  seconds: number,
  untilTimeOver: number,
  untilFrozen: number,
): Result | null {
  // First, because winning and losing in the same step counts as a win.
  if (game.shardsDelivered >= game.shardsNeeded) return { won: true, reason: "shards" };
  // A long step can reach both ends. Then the earlier one is the reason.
  if (untilFrozen <= seconds && untilFrozen < untilTimeOver)
    return { won: false, reason: "frozen" };
  if (untilTimeOver <= seconds) return { won: false, reason: "time" };
  return null;
}
