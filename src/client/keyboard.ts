import type { Input } from "../game/input.ts";
import type { PlayerInput } from "../server/player-input.ts";
import type { GameConnection } from "./connect.ts";

/** The place of a key on the keyboard and not its letter, so WASD is also right on a French one. */
const MOVES: Readonly<Record<string, readonly [x: number, y: number]>> = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};
const ACTS = ["KeyE", "Space"];

/** A key that is pressed here writes a text or clicks a button. */
const FIELDS = "input, textarea, select, button";

/** Turns the keys that are down into the input of a player. Two opposite keys cancel out. */
export function inputOf(keys: ReadonlySet<string>): Input {
  let x = 0;
  let y = 0;
  for (const key of keys) {
    const move = MOVES[key];
    if (!move) continue;
    x += move[0];
    y += move[1];
  }
  // The arrow and the letter for one direction can both be down.
  return { move: { x: Math.sign(x), y: Math.sign(y) }, act: ACTS.some((key) => keys.has(key)) };
}

/** Calls onChange with the new input whenever a key of the game goes down or up. */
export function watchKeyboard(page: EventTarget, onChange: (input: Input) => void) {
  const keys = new Set<string>();

  page.addEventListener("keydown", (event) => {
    const { code, ctrlKey, metaKey, altKey } = event as KeyboardEvent;
    if (!(code in MOVES || ACTS.includes(code))) return;
    // With one of these keys it is a command for the browser, for example Ctrl+S.
    if (ctrlKey || metaKey || altKey) return;
    if (event.target instanceof Element && event.target.closest(FIELDS)) return;
    // Arrows and Space would scroll the page.
    event.preventDefault();
    // A key that stays down sends this event again and again.
    if (keys.has(code)) return;
    keys.add(code);
    onChange(inputOf(keys));
  });
  // Also counts inside a text field, because the key may have gone down before.
  page.addEventListener("keyup", (event) => {
    if (keys.delete((event as KeyboardEvent).code)) onChange(inputOf(keys));
  });
  // Without the focus the page never hears that a key went up.
  page.addEventListener("blur", () => {
    if (keys.size === 0) return;
    keys.clear();
    onChange(inputOf(keys));
  });
}

/** Sends what the player wants to do. The server alone decides where the player then is. */
export function sendKeyboard(page: EventTarget, room: GameConnection) {
  const input = room.input<PlayerInput>();
  watchKeyboard(page, ({ move, act }) => {
    input.data.x = move.x;
    input.data.y = move.y;
    input.data.act = act;
    input.send();
  });
  // The server forgets the keys when the connection breaks.
  room.onReconnect(() => {
    input.send();
  });
}
