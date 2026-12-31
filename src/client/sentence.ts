import { CONFIG } from "../game/config.ts";
import type { GameConnection } from "./connect.ts";

export const JOINING = "Joining the game.";
export const LOST = "The connection is lost. Trying to get it back.";
export const ENDED = "The connection to the game ended. Reload the page to join again.";

/** Until the lobby has a screen of its own. */
export function lobbyText({ roomId, sessionId, state }: GameConnection): string {
  const { seats, host } = state;
  const here = `Players here: ${seats.size} of ${CONFIG.maxPlayers}. Friends join with the code ${roomId}.`;
  if (host !== sessionId) return `${here} Wait until the host starts the round.`;
  return `${here} Press Enter to start with at least ${CONFIG.minPlayers} players.`;
}

/**
 * Tells the sentence that stands in for the picture, or "" while the player is in a round.
 * It follows the events of the connection and not the pictures, because a browser draws no
 * pictures while the page is in the background. The sentence there would stay an old one.
 */
export function watchSentence(room: GameConnection, show: (sentence: string) => void) {
  /** What is wrong with the connection, or "" when it is fine. */
  let trouble = JOINING;

  function update() {
    if (trouble) return show(trouble);
    const { phase, players } = room.state;
    show(phase !== "lobby" && players.has(room.sessionId) ? "" : lobbyText(room));
  }

  room.onStateChange(() => {
    // The first state comes a moment after joining.
    if (trouble === JOINING) trouble = "";
    update();
  });
  // The connection broke. The SDK tries to get it back for a while, and then the room is left.
  room.onDrop(() => {
    trouble = LOST;
    update();
  });
  room.onReconnect(() => {
    trouble = "";
    update();
  });
  room.onLeave(() => {
    trouble = ENDED;
    update();
  });
  update();
}
