import { describe, expect, it } from "vitest";
import { CONFIG } from "../../src/game/config.ts";
import { cleanName, LONGEST_NAME, Seats } from "../../src/server/seats.ts";

describe("cleanName", () => {
  it.each([
    ["Ada", "Ada"],
    ["  Ada   Lovelace ", "Ada Lovelace"],
    ["Ada\nLovelace\t", "Ada Lovelace"],
    ["Zoë 🏮", "Zoë 🏮"],
    ["<b>Ada</b>", "<b>Ada</b>"],
    // Signs that nobody sees: a zero width space, one that turns the text around, and a bell.
    ["A\u200bd\u202ea\u0007", "Ada"],
    ["\u200b \u200b", ""],
    ["", ""],
  ])("makes %j into %j", (name, clean) => {
    expect(cleanName(name)).toBe(clean);
  });

  it("cuts a name that is too long, and leaves the longest one", () => {
    const longest = "a".repeat(LONGEST_NAME);
    expect(cleanName(longest)).toBe(longest);
    expect(cleanName(`${longest}b`)).toBe(longest);
    expect(cleanName("🏮".repeat(LONGEST_NAME + 1))).toBe("🏮".repeat(LONGEST_NAME));
    expect(cleanName(`${"a".repeat(LONGEST_NAME - 1)} b`)).toBe("a".repeat(LONGEST_NAME - 1));
  });

  it.each([undefined, null, 7, true, ["Ada"], { name: "Ada" }])("takes no name from %j", (name) => {
    expect(cleanName(name)).toBe("");
  });
});

describe("the seats", () => {
  function seatsOf(...keys: string[]) {
    const seats = new Seats();
    for (const key of keys) seats.add(key, key.toUpperCase());
    return seats;
  }

  it("keep the order in which the players came", () => {
    const seats = seatsOf("a", "b", "c");
    seats.remove("b");
    seats.add("d", "D");
    expect(seats.list).toEqual([
      { key: "a", name: "A", bot: false },
      { key: "c", name: "C", bot: false },
      { key: "d", name: "D", bot: false },
    ]);
  });

  it("make the next one host when the host goes", () => {
    const seats = seatsOf("a", "b", "c");
    expect(seats.host).toBe("a");
    seats.remove("a");
    expect(seats.host).toBe("b");
    seats.leave("b");
    expect(seats.host).toBe("c");
    seats.leave("c");
    expect(seats.host).toBe("");
  });

  it("keep the seat of somebody who leaves during a round", () => {
    const seats = seatsOf("a", "b");
    seats.leave("a");
    expect(seats.list.map(({ key }) => key)).toEqual(["a", "b"]);
    seats.freeGone();
    expect(seats.list.map(({ key }) => key)).toEqual(["b"]);
  });

  it("have no host while nobody is here, because a bot can't be one", () => {
    const seats = seatsOf("a");
    seats.addBot();
    seats.remove("a");
    expect(seats.host).toBe("");
  });

  it("give the seat of the newest bot to a person", () => {
    const seats = seatsOf("a");
    seats.addBot();
    seats.addBot();
    expect(seats.replaceBot("b", " Bob ")).toBe("bot-2");
    expect(seats.list[2]).toEqual({ key: "b", name: "Bob", bot: false });
    expect(seats.replaceBot("c", "")).toBe("bot-1");
    expect(seats.replaceBot("d", "")).toBeNull();
    expect(seats.list.map(({ key }) => key)).toEqual(["a", "c", "b"]);
  });

  it("take bots until they are full, and give every bot its own key", () => {
    const seats = seatsOf("a");
    const keys = () => seats.list.map(({ key }) => key);
    for (let count = 0; count < CONFIG.maxPlayers; count++) seats.addBot();
    expect(keys()).toEqual(["a", "bot-1", "bot-2", "bot-3"]);
    expect(seats.full).toBe(true);
    seats.removeBot("bot-1");
    expect(seats.full).toBe(false);
    seats.addBot();
    expect(keys()).toEqual(["a", "bot-2", "bot-3", "bot-1"]);
    seats.removeBot("a");
    expect(keys()).toContain("a");
  });
});
