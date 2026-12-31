import { describe, expect, it } from "vitest";
import { hudItems, type OwnNumbers, type RoundNumbers } from "../../src/client/hud.ts";
import { CONFIG } from "../../src/game/config.ts";

const START: RoundNumbers & OwnNumbers = {
  timeLeft: CONFIG.roundSeconds,
  shardsDelivered: 0,
  shardsNeeded: 7,
  oil: CONFIG.oilSeconds,
  warmth: CONFIG.warmthSeconds,
  frozen: false,
};

/** The item with this name, after some numbers changed. */
function itemOf(label: string, changes: Partial<typeof START> = {}) {
  const now = { ...START, ...changes };
  const item = hudItems(now, now).find((each) => each.label === label);
  if (!item) throw new Error(`There is no ${label}`);
  return item;
}

describe("the numbers of a round", () => {
  it("are time, shards, oil and warmth, and none warns at the start", () => {
    const items = hudItems(START, START);
    expect(items.map(({ label }) => label)).toEqual(["Time", "Shards", "Oil", "Your warmth"]);
    expect(items.filter(({ low }) => low)).toEqual([]);
  });

  it.each([
    [125, "2:05"],
    [60, "1:00"],
    [59.1, "1:00"],
    [9.5, "0:10"],
    [0.1, "0:01"],
    [0, "0:00"],
  ])("shows %d seconds of time as %s", (timeLeft, value) => {
    expect(itemOf("Time", { timeLeft }).value).toBe(value);
  });

  it("shows delivered and needed shards", () => {
    const shards = itemOf("Shards", { shardsDelivered: 3 });
    expect(shards.value).toBe("3 of 7");
    expect(shards.part).toBeCloseTo(3 / 7);
  });

  it("never warns about shards, because few shards are not a danger", () => {
    expect(itemOf("Shards", { shardsDelivered: 0 }).low).toBe(false);
  });

  it.each([
    ["Time", "timeLeft", CONFIG.roundSeconds],
    ["Oil", "oil", CONFIG.oilSeconds],
    ["Your warmth", "warmth", CONFIG.warmthSeconds],
  ])("warns when a quarter of %s is left, and not before", (label, name, full) => {
    expect(itemOf(label, { [name]: full * 0.26 }).low).toBe(false);
    expect(itemOf(label, { [name]: full * 0.25 }).low).toBe(true);
    expect(itemOf(label, { [name]: 0 }).low).toBe(true);
  });

  it("says in words that the lantern is empty", () => {
    expect(itemOf("Oil", { oil: 0 }).value).toBe("Empty");
    expect(itemOf("Oil", { oil: 0.1 }).value).toBe("1 s");
  });

  it("warns while the player is frozen, whatever the warmth says", () => {
    const warmth = itemOf("Your warmth", { warmth: CONFIG.warmthSeconds, frozen: true });
    expect(warmth).toMatchObject({ value: "Frozen", part: 0, low: true });
  });

  it("keeps the bar inside its box", () => {
    expect(itemOf("Shards", { shardsDelivered: 9 }).part).toBe(1);
    expect(itemOf("Oil", { oil: -1 }).part).toBe(0);
  });
});
