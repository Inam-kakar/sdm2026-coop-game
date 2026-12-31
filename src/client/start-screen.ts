import type { Wish } from "./connect.ts";

const LONGEST_NAME = 16;
/** The browser remembers the name under this key, so a player types it only once. */
const NAME_KEY = "lantern-name";

export interface StartScreen {
  /** Shows the form, with the reason why joining failed and the code that was tried. */
  show(problem?: string, code?: string | null): void;
  hide(): void;
}

/** The first thing a player sees: a name, a button for a new room, and a field for a code. */
export function createStartScreen(
  parent: HTMLElement,
  onChoose: (wish: Wish) => void,
): StartScreen {
  const screen = document.createElement("div");
  screen.className = "screen";
  screen.hidden = true;
  // Two forms, so Enter always does what belongs to the field: create in the name, join in the code.
  screen.innerHTML = `
    <h1>Lantern</h1>
    <p>Bring the light shards home together before the night wins.</p>
    <p class="problem" role="alert"></p>
    <form>
      <label for="name">Your name</label>
      <input id="name" maxlength="${LONGEST_NAME}" autocomplete="nickname" spellcheck="false" />
      <button>Create room</button>
    </form>
    <form>
      <label for="code">Or join a friend with their code</label>
      <input id="code" pattern="\\s*[A-Za-z]{4}\\s*" title="The four letters of the room" required
        autocomplete="off" autocapitalize="characters" spellcheck="false" />
      <button>Join room</button>
    </form>`;
  parent.append(screen);

  const [createForm, joinForm] = screen.querySelectorAll("form");
  const nameField = screen.querySelector<HTMLInputElement>("#name");
  const codeField = screen.querySelector<HTMLInputElement>("#code");
  const problemText = screen.querySelector(".problem");
  if (!createForm || !joinForm || !nameField || !codeField || !problemText) {
    throw new Error("A part of the start screen is missing");
  }
  nameField.value = savedName();

  const choose = (event: Event, code: string | null) => {
    event.preventDefault();
    const name = nameField.value.trim();
    saveName(name);
    onChoose({ name, code });
  };
  createForm.addEventListener("submit", (event) => choose(event, null));
  joinForm.addEventListener("submit", (event) => {
    choose(event, codeField.value.trim().toUpperCase());
  });

  return {
    show(problem = "", code = null) {
      screen.hidden = false;
      problemText.textContent = problem;
      if (code) codeField.value = code;
      (code ? codeField : nameField).focus();
    },
    hide() {
      screen.hidden = true;
    },
  };
}

/** The name from the last visit, or "". A browser that blocks its storage throws an error here. */
export function savedName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

function saveName(name: string) {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    // Then the player types it again next time.
  }
}
