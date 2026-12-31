import type { GameConnection } from "./connect.ts";

export const JOINING = "Joining the game.";
export const LOST = "The connection is lost. Trying to get it back.";
export const ENDED = "The connection to the game ended. Reload the page to join again.";

/**
 * Tells what is wrong with the connection, or "" when it is fine. It tells it again after every
 * change of the state, so the page can show the screen that fits.
 * It follows the events of the connection and not the pictures, because a browser draws no
 * pictures while the page is in the background. The sentence there would stay an old one.
 */
export function watchSentence(room: GameConnection, show: (sentence: string) => void) {
  let trouble = JOINING;

  const update = () => show(trouble);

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
