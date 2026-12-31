import { Callbacks, type Room, type SchemaSerializer } from "@colyseus/sdk";
import { ColyseusTestServer } from "@colyseus/testing";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { Game } from "../../src/game/state.ts";
import { step } from "../../src/game/step.ts";
import { server } from "../../src/server/index.ts";
import type { RoomState } from "../../src/server/room-state.ts";
import { freePort } from "./free-port.ts";

// The rules stay real, but a test can change the game in one step. So it needs no rule for hands.
vi.mock("../../src/game/step.ts", { spy: true });

type Browser = Room<unknown, RoomState>;

/** Waits for a condition and not for a time. Gives up after five seconds. */
const eventually = (check: () => void) => vi.waitFor(check, { timeout: 5000, interval: 10 });

/** Changes the running game, in the same way as a rule does it: inside a step. */
const changeGame = (change: (game: Game) => void) =>
  vi.mocked(step).mockImplementationOnce((game) => {
    const next = structuredClone(game);
    change(next);
    return next;
  });

/** Counts everything about things that arrives at this browser from now on. */
function countNews({ state, serializer }: Browser) {
  const news = { count: 0 };
  const { decoder } = serializer as SchemaSerializer<RoomState>;
  Callbacks.getRawChanges(decoder, (changes) => {
    const about = new Set<unknown>([state.things, ...state.things.values()]);
    news.count += changes.filter(({ ref }) => about.has(ref)).length;
  });
  return news;
}

describe("the things on the ground", () => {
  let colyseus: ColyseusTestServer;

  beforeAll(async () => {
    await server.listen(await freePort());
    colyseus = new ColyseusTestServer(server);
  });

  afterEach(() => colyseus.cleanup());

  afterAll(() => colyseus.shutdown());

  async function openWithTwo() {
    vi.mocked(step).mockClear();
    const a: Browser = await colyseus.sdk.create<RoomState>("lantern");
    const b: Browser = await colyseus.sdk.joinById<RoomState>(a.roomId);
    a.send("start");
    for (const { state } of [a, b]) await eventually(() => expect(state.players.size).toBe(2));
    // The players can arrive before the first step of the round.
    await eventually(() => expect(step).toHaveBeenCalled());
    const game = vi.mocked(step).mock.lastCall?.[0];
    if (!game) throw new Error("No step ran");
    return { both: [a, b], things: game.things };
  }

  it("are sent to both browsers with their kind and place", async () => {
    const { both, things } = await openWithTwo();
    const shown = things.map(({ id, kind, position }) => [id, { kind, ...position }]);
    expect(new Set(things.map(({ kind }) => kind))).toEqual(new Set(["shard", "oil"]));
    for (const { state } of both) {
      await eventually(() => expect(state.things.toJSON()).toEqual(Object.fromEntries(shown)));
    }
  });

  it("disappear for both when they are picked up, and appear where they are dropped", async () => {
    const { both, things } = await openWithTwo();
    const [first] = things;
    if (!first) throw new Error("The island is empty");
    changeGame((game) => {
      game.things = game.things.filter(({ id }) => id !== first.id);
    });
    for (const { state } of both) {
      await eventually(() => expect(state.things.has(first.id)).toBe(false));
      expect(state.things.size).toBe(things.length - 1);
    }

    changeGame((game) => {
      game.things.push({ id: "dropped", kind: first.kind, position: { x: 5.5, y: 6.25 } });
    });
    for (const { state } of both) {
      await eventually(() =>
        expect(state.things.get("dropped")?.toJSON()).toEqual({
          kind: first.kind,
          x: 5.5,
          y: 6.25,
        }),
      );
      expect(state.things.size).toBe(things.length);
    }
  });

  it("cost nothing while they stay where they are", async () => {
    const { both, things } = await openWithTwo();
    for (const browser of both) {
      const news = countNews(browser);
      const before = browser.state.timeLeft;
      await eventually(() => expect(browser.state.timeLeft).toBeLessThan(before - 0.5));
      expect(news.count).toBe(0);
      // The counter works: one thing that moves is news.
      changeGame((game) => {
        const [thing] = game.things;
        if (thing) thing.position = { x: 1.5, y: 1.5 };
      });
      await eventually(() => expect(news.count).toBeGreaterThan(0));
      changeGame((game) => {
        game.things = structuredClone(things);
      });
      await eventually(() => expect(browser.state.things.get("shard-1")?.x).not.toBe(1.5));
    }
  });
});
