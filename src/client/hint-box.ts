import type { GameConnection } from "./connect.ts";
import { Hints, momentOf } from "./hints.ts";

/** The browser remembers under this key what the player already knows. */
const HINTS_KEY = "lantern-hints";

/** Shows one short hint at a time at the bottom of the page, as long as the player needs it. */
export function showHints(parent: HTMLElement, room: GameConnection) {
  const hints = new Hints(loadKnown());
  let savedCount = hints.known.length;
  let ground = "";

  const box = document.createElement("aside");
  box.className = "hint";
  box.hidden = true;
  const sentence = document.createElement("p");
  // Screen readers read a new hint aloud.
  sentence.role = "status";
  const off = document.createElement("button");
  off.className = "off";
  off.textContent = "No more hints";
  box.append(sentence, off);
  parent.append(box);

  function show(text: string) {
    if (sentence.textContent !== text) sentence.textContent = text;
    box.hidden = text === "";
  }

  function save() {
    const { known } = hints;
    if (known.length === savedCount) return;
    savedCount = known.length;
    saveKnown(known);
  }

  room.onStateChange(() => {
    const { state } = room;
    if (state.ground !== ground) {
      ground = state.ground;
      hints.startRound();
    }
    const moment = momentOf(state, room.sessionId);
    show(moment ? hints.next(moment) : "");
    save();
  });
  // Then a sentence about the connection is on the page.
  room.onDrop(() => show(""));
  room.onLeave(() => show(""));
  off.addEventListener("click", () => {
    hints.turnOff();
    save();
    show("");
  });
}

/** A browser that blocks its storage throws an error. Then the hints come again next time. */
function loadKnown(): string[] {
  try {
    const known: unknown = JSON.parse(localStorage.getItem(HINTS_KEY) ?? "[]");
    return Array.isArray(known) ? known.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function saveKnown(known: string[]) {
  try {
    localStorage.setItem(HINTS_KEY, JSON.stringify(known));
  } catch {
    // See above.
  }
}
