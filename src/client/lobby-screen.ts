import { CONFIG } from "../game/config.ts";
import type { GameConnection } from "./connect.ts";

interface Seat {
  number: number;
  name: string;
  bot: boolean;
}

/** One place in the list. An empty place has no key. */
export interface Place {
  key: string;
  text: string;
  /** Can this player send the bot away? */
  removable: boolean;
}

export interface LobbyView {
  places: Place[];
  isHost: boolean;
  canStart: boolean;
  canAddBot: boolean;
  /** What happens next, in one sentence. */
  next: string;
}

/** What one player sees of the lobby. */
export function lobbyView(
  { host, seats }: { host: string; seats: Iterable<[string, Seat]> },
  own: string,
): LobbyView {
  const team = [...seats].sort(([, a], [, b]) => a.number - b.number);
  const isHost = host === own;
  const places = team.map(([key, { name, bot }]) => {
    const notes = [bot && "bot", key === own && "you", key === host && "host"].filter(Boolean);
    const text = notes.length > 0 ? `${name} (${notes.join(", ")})` : name;
    return { key, text, removable: isHost && bot };
  });
  while (places.length < CONFIG.maxPlayers) {
    places.push({ key: "", text: "Empty place", removable: false });
  }
  const enough = team.length >= CONFIG.minPlayers;
  const hostName = team.find(([key]) => key === host)?.[1].name ?? "the host";
  return {
    places,
    isHost,
    canStart: isHost && enough,
    canAddBot: isHost && team.length < CONFIG.maxPlayers,
    next: nextStep(isHost, enough, hostName),
  };
}

function nextStep(isHost: boolean, enough: boolean, hostName: string): string {
  if (!isHost) return `Waiting for ${hostName} to start the round.`;
  if (enough) return "Start when everybody is here.";
  return `A round needs ${CONFIG.minPlayers} players. Invite a friend or add a bot.`;
}

export interface LobbyScreen {
  /** Shows the lobby as it is now. */
  show(): void;
  hide(): void;
}

/** The place where the team gathers before a round. */
export function createLobbyScreen(parent: HTMLElement, room: GameConnection): LobbyScreen {
  const screen = document.createElement("section");
  screen.className = "screen";
  screen.hidden = true;
  screen.innerHTML = `
    <h1>Lantern</h1>
    <p>The code of this room</p>
    <p class="code"></p>
    <button class="copy quiet">Copy the link for friends</button>
    <ol class="places"></ol>
    <p class="next" role="status"></p>
    <button class="add quiet">Add a bot</button>
    <button class="start">Start the round</button>`;
  parent.append(screen);

  const find = <Part extends HTMLElement>(name: string) => {
    const part = screen.querySelector<Part>(name);
    if (!part) throw new Error(`The lobby has no ${name}`);
    return part;
  };
  const copy = find<HTMLButtonElement>(".copy");
  const list = find(".places");
  const next = find(".next");
  const add = find<HTMLButtonElement>(".add");
  const start = find<HTMLButtonElement>(".start");
  find(".code").textContent = room.roomId;
  let shown = "";

  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      copy.textContent = "The link is copied";
    } catch {
      copy.textContent = "Copy the address of this page";
    }
  });
  add.addEventListener("click", () => room.send("addBot"));
  start.addEventListener("click", () => room.send("start"));

  function createPlace({ key, text, removable }: Place): HTMLElement {
    const item = document.createElement("li");
    item.className = key ? "" : "empty";
    item.append(text);
    if (removable) {
      const remove = document.createElement("button");
      remove.className = "quiet remove";
      remove.textContent = "Remove";
      remove.ariaLabel = `Remove ${text}`;
      remove.addEventListener("click", () => {
        room.send("removeBot", key);
        // This button goes away with the bot, and the keyboard needs a place to go on.
        add.focus();
      });
      item.append(remove);
    }
    return item;
  }

  return {
    show() {
      const view = lobbyView(room.state, room.sessionId);
      const wasHidden = screen.hidden;
      screen.hidden = false;
      const text = JSON.stringify(view);
      // The state comes many times a second. New buttons each time would lose clicks and the focus.
      if (text !== shown) {
        shown = text;
        list.replaceChildren(...view.places.map(createPlace));
        next.textContent = view.next;
        add.hidden = !view.isHost;
        start.hidden = !view.isHost;
        // Not "disabled", because a disabled button loses the focus.
        add.ariaDisabled = String(!view.canAddBot);
        start.ariaDisabled = String(!view.canStart);
      }
      if (wasHidden) (view.isHost ? start : copy).focus();
    },
    hide() {
      screen.hidden = true;
      copy.textContent = "Copy the link for friends";
    },
  };
}
