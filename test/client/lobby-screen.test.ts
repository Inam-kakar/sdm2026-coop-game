import { describe, expect, it } from "vitest";
import { lobbyView } from "../../src/client/lobby-screen.ts";
import { CONFIG } from "../../src/game/config.ts";

const ADA = ["a", { number: 1, name: "Ada", bot: false }] as const;
const BOB = ["b", { number: 2, name: "Bob", bot: false }] as const;
const bot = (number: number) =>
  [`bot-${number}`, { number, name: `Bot ${number}`, bot: true }] as const;

function view(own: string, ...team: (typeof ADA | typeof BOB | ReturnType<typeof bot>)[]) {
  return lobbyView({ host: "a", seats: team.map(([key, seat]) => [key, seat]) }, own);
}

describe("lobbyView", () => {
  it("shows players, bots and empty places in the order of the seats", () => {
    const { places } = view("a", bot(3), BOB, ADA);
    expect(places).toHaveLength(CONFIG.maxPlayers);
    expect(places.map(({ text }) => text)).toEqual([
      "Ada (you, host)",
      "Bob",
      "Bot 3 (bot)",
      "Empty place",
    ]);
  });

  it("lets the host start only with enough players", () => {
    expect(view("a", ADA)).toMatchObject({ isHost: true, canStart: false, canAddBot: true });
    expect(view("a", ADA).next).toContain(String(CONFIG.minPlayers));
    expect(view("a", ADA, bot(2)).canStart).toBe(true);
  });

  it("has no place for another bot in a full room", () => {
    expect(view("a", ADA, BOB, bot(3)).canAddBot).toBe(true);
    expect(view("a", ADA, BOB, bot(3), bot(4)).canAddBot).toBe(false);
  });

  it("lets only the host send bots away, and nobody a person", () => {
    const removable = (own: string) =>
      view(own, ADA, BOB, bot(3)).places.map(({ removable }) => removable);
    expect(removable("a")).toEqual([false, false, true, false]);
    expect(removable("b")).toEqual([false, false, false, false]);
  });

  it("tells the others who they wait for", () => {
    expect(view("b", ADA, BOB)).toMatchObject({
      isHost: false,
      canStart: false,
      canAddBot: false,
      next: "Waiting for Ada to start the round.",
    });
  });
});
