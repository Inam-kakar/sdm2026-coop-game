import type { Input } from "../input.ts";
import type { Game } from "../state.ts";
import { gather } from "./gather.ts";
import { lead } from "./lead.ts";
import { bringOil, oilRun } from "./oil.ts";
import { type Walk, walkTo } from "./path.ts";

/** What a bot remembers from one step to the next. Null at the start of a round. */
export type Memory = Walk | null;

const REST: Input = { move: { x: 0, y: 0 }, act: false };

/**
 * Decides what a bot does in this step. It returns only an input, like the keys of a person, and
 * never changes the game. The browsers get the same facts, so a bot knows nothing secret.
 */
export function think(game: Game, id: string, memory: Memory): { input: Input; memory: Memory } {
  const player = game.players.find((each) => each.id === id);
  if (!player || player.frozen) return { input: REST, memory: null };

  const run = oilRun(game);
  const plan =
    player.carries === "lantern"
      ? lead(game, player)
      : (bringOil(game, player, run) ?? gather(game, player, run?.player.id));
  // A press counts only after the key was up, so the bot lets go of it for a step.
  const act = plan.press && !player.acting;
  if (!plan.goal) return { input: { ...REST, act }, memory: null };
  const { move, walk } = walkTo(game.island, player.position, plan.goal, memory);
  // The way to the lighthouse ends beside it. From there the bot walks against it, to be in reach.
  const straight = { x: plan.goal.x - player.position.x, y: plan.goal.y - player.position.y };
  return { input: { move: walk.path.length > 0 ? move : straight, act }, memory: walk };
}
