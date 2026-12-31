import { CONFIG } from "../game/config.ts";

/** From this part of the full amount on, a number warns. */
const LOW = 0.25;

/** What the numbers on the screen are made of. All of it comes from the state of the server. */
export interface RoundNumbers {
  timeLeft: number;
  shardsDelivered: number;
  shardsNeeded: number;
  oil: number;
}

/** The numbers of the player of this browser. */
export interface OwnNumbers {
  warmth: number;
  frozen: boolean;
}

export interface HudItem {
  label: string;
  value: string;
  /** How long the bar is, from 0 to 1. */
  part: number;
  /** Should the player do something about it soon? */
  low: boolean;
}

export interface Hud {
  show(round: RoundNumbers, own: OwnNumbers): void;
  hide(): void;
}

/** What the players read, always in the same order. */
export function hudItems(round: RoundNumbers, own: OwnNumbers): HudItem[] {
  const { timeLeft, shardsDelivered, shardsNeeded, oil } = round;
  const { warmth, frozen } = own;
  const shards = { label: "Shards", value: `${shardsDelivered} of ${shardsNeeded}`, low: false };
  return [
    running("Time", clock(timeLeft), timeLeft / CONFIG.roundSeconds),
    { ...shards, part: partOf(shardsDelivered / shardsNeeded) },
    running("Oil", oil > 0 ? inSeconds(oil) : "Empty", oil / CONFIG.oilSeconds),
    // A frozen player may already have warmth again, but nothing is fine yet.
    frozen
      ? running("Your warmth", "Frozen", 0)
      : running("Your warmth", inSeconds(warmth), warmth / CONFIG.warmthSeconds),
  ];
}

/** Something that runs out. */
function running(label: string, value: string, share: number): HudItem {
  const part = partOf(share);
  return { label, value, part, low: part <= LOW };
}

function partOf(share: number): number {
  return Math.min(1, Math.max(0, share));
}

/** Rounded up, so it says zero only when nothing is left. */
function inSeconds(seconds: number): string {
  return `${Math.ceil(seconds)} s`;
}

function clock(seconds: number): string {
  const left = Math.ceil(seconds);
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
}

/** The numbers of the round at the top of the page, over the picture of the game. */
export function createHud(parent: HTMLElement): Hud {
  const list = document.createElement("dl");
  list.className = "hud";
  list.hidden = true;
  parent.append(list);
  const boxes: ReturnType<typeof createBox>[] = [];

  return {
    show(round, own) {
      list.hidden = false;
      for (const [index, item] of hudItems(round, own).entries()) {
        boxes[index] ??= createBox(list);
        boxes[index](item);
      }
    },
    hide() {
      list.hidden = true;
    },
  };
}

/** One number with its name and a bar. Returns the function that changes what it shows. */
function createBox(list: HTMLElement): (item: HudItem) => void {
  const box = document.createElement("div");
  const label = document.createElement("dt");
  const value = document.createElement("dd");
  const bar = document.createElement("div");
  bar.className = "bar";
  box.append(label, value, bar);
  list.append(box);
  let before = "";

  return (item) => {
    // This runs for every picture, but the page changes only when a person can see it.
    const percent = Math.round(item.part * 100);
    const now = `${item.value} ${percent}`;
    if (now === before) return;
    before = now;
    // A sign, a word and a thick frame, so the warning does not need the colour.
    label.textContent = item.low ? `⚠ ${item.label} low` : item.label;
    value.textContent = item.value;
    box.className = item.low ? "low" : "";
    bar.style.width = `${percent}%`;
  };
}
