import type { GameConnection } from "./connect.ts";

/** The numbers of the last round, as the server sends them. */
interface Result {
  won: boolean;
  reason: string;
  shardsDelivered: number;
  shardsNeeded: number;
  seconds: number;
  freezes: number;
  rescues: number;
}

/** What the server calls the reasons, in words for the team. */
const REASONS: Readonly<Record<string, string>> = {
  shards: "All the shards are home, and the lighthouse shines again.",
  time: "The night was over before all the shards were home.",
  frozen: "The whole team was frozen, so nobody could help.",
};

export interface EndView {
  title: string;
  reason: string;
  /** The round of the whole team. Nobody is compared with anybody. */
  summary: string[];
}

export function endView(result: Result): EndView {
  const { won, reason, shardsDelivered, shardsNeeded, seconds, freezes, rescues } = result;
  return {
    title: won ? "You brought the light home" : "The night won",
    reason: REASONS[reason] ?? "",
    summary: [
      `${shardsDelivered} of ${shardsNeeded} shards delivered`,
      `${Math.round(seconds)} seconds on the island`,
      `Frozen ${times(freezes)}, thawed ${times(rescues)}`,
    ],
  };
}

function times(count: number): string {
  return count === 1 ? "once" : `${count} times`;
}

export interface EndScreen {
  /** Shows the end of the round as it is now. */
  show(): void;
  hide(): void;
}

/** Tells the team how the round ended and lets the host start again. */
export function createEndScreen(parent: HTMLElement, room: GameConnection): EndScreen {
  const screen = document.createElement("section");
  screen.className = "screen";
  screen.hidden = true;
  const title = document.createElement("h1");
  // The focus goes here for everybody who has no button, so a screen reader reads the result.
  title.tabIndex = -1;
  const reason = document.createElement("p");
  const summary = document.createElement("ul");
  const again = document.createElement("button");
  again.textContent = "Play again";
  const wait = document.createElement("p");
  screen.append(title, reason, summary, again, wait);
  parent.append(screen);

  again.addEventListener("click", () => room.send("again"));

  return {
    show() {
      const { host, seats } = room.state;
      const isHost = host === room.sessionId;
      // The host can change while the others read this, for example when the old one leaves.
      again.hidden = !isHost;
      wait.hidden = isHost;
      const waiting = `Waiting for ${seats.get(host)?.name ?? "the host"} to play again.`;
      if (wait.textContent !== waiting) wait.textContent = waiting;
      if (!screen.hidden) return;

      screen.hidden = false;
      const view = endView(room.state);
      title.textContent = view.title;
      reason.textContent = view.reason;
      summary.replaceChildren(
        ...view.summary.map((text) => {
          const line = document.createElement("li");
          line.textContent = text;
          return line;
        }),
      );
      (isHost ? again : title).focus();
    },
    hide() {
      screen.hidden = true;
    },
  };
}
