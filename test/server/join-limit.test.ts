import { Client } from "@colyseus/sdk";
import { ColyseusTestServer } from "@colyseus/testing";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { CONFIG } from "../../src/game/config.ts";
import { server } from "../../src/server/index.ts";
import { addressOf, JOINS_PER_MINUTE, JoinLimit } from "../../src/server/join-limit.ts";
import { freePort } from "./free-port.ts";

const MINUTE = 60_000;

describe("the limit for one address", () => {
  function limitAt(start: number) {
    const clock = { time: start };
    const limit = new JoinLimit();
    limit.now = () => clock.time;
    const ask = (times: number, address = "a") =>
      Array.from({ length: times }, () => limit.allows(address)).filter(Boolean).length;
    return { clock, ask };
  }

  it("lets the last allowed try through and refuses the next one", () => {
    const { ask } = limitAt(0);
    expect(ask(JOINS_PER_MINUTE)).toBe(JOINS_PER_MINUTE);
    expect(ask(1)).toBe(0);
  });

  it("does not count one address for another", () => {
    const { ask } = limitAt(0);
    ask(JOINS_PER_MINUTE + 1);
    expect(ask(1, "b")).toBe(1);
  });

  it("starts again after one minute and not earlier", () => {
    const { clock, ask } = limitAt(500);
    ask(JOINS_PER_MINUTE);
    clock.time += MINUTE - 1;
    expect(ask(1)).toBe(0);
    clock.time += 1;
    expect(ask(JOINS_PER_MINUTE + 1)).toBe(JOINS_PER_MINUTE);
  });

  it("keeps the minute of an address when the one of another ends", () => {
    const { clock, ask } = limitAt(0);
    ask(1, "early");
    clock.time += MINUTE / 2;
    ask(JOINS_PER_MINUTE, "late");
    clock.time += MINUTE / 2;
    expect(ask(1, "early")).toBe(1);
    expect(ask(1, "late")).toBe(0);
  });
});

describe("addressOf", () => {
  const from = (headers: Record<string, string>) => addressOf(new Headers(headers));

  it("believes only the header that Cloudflare writes", () => {
    const lies = { "x-real-ip": "6.6.6.6", "x-forwarded-for": "6.6.6.6", "x-client-ip": "6.6.6.6" };
    expect(from({ ...lies, "cf-connecting-ip": "203.0.113.1" })).toBe("203.0.113.1");
    expect(from(lies)).toBe(from({}));
  });

  it("sees one home behind all its IPv6 addresses", () => {
    const home = from({ "cf-connecting-ip": "2001:db8:0:7::1" });
    expect(from({ "cf-connecting-ip": "2001:DB8:0000:7:aaaa:bbbb:cccc:dddd" })).toBe(home);
    expect(from({ "cf-connecting-ip": "2001:db8:0:8::1" })).not.toBe(home);
    expect(from({ "cf-connecting-ip": "2001:db8::1" })).not.toBe(home);
  });
});

// The server of the game itself, with real requests.
describe("joining on the host", () => {
  let colyseus: ColyseusTestServer;
  let address: string;

  beforeAll(async () => {
    const port = await freePort();
    address = `http://localhost:${port}`;
    await server.listen(port);
    colyseus = new ColyseusTestServer(server);
  });

  beforeEach(() => {
    vi.stubEnv("RENDER", "true");
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    await colyseus.cleanup();
  });

  afterAll(() => colyseus.shutdown());

  /** Asks like a browser does. Every test has visitors of its own, because the server counts on. */
  const ask = (visitor: string, path: string, headers = {}) =>
    fetch(`${address}/matchmake/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": visitor, ...headers },
      body: "{}",
    });

  async function tryCodes(visitor: string, times: number, headers = (_count: number) => ({})) {
    const answers: number[] = [];
    for (let count = 0; count < times; count++) {
      answers.push((await ask(visitor, "joinById/ZZZZ", headers(count))).status);
    }
    return answers;
  }

  it("refuses an address that tries many wrong codes, and tells the reason", async () => {
    const answers = await tryCodes("203.0.113.1", JOINS_PER_MINUTE);
    expect(answers).not.toContain(429);
    const refused = await ask("203.0.113.1", "joinById/ZZZZ");
    expect(refused.status).toBe(429);
    expect(await refused.json()).toEqual({
      code: 429,
      error: expect.stringContaining("Wait a minute"),
    });
    // The library in the browser hands both to the page.
    const browser = new Client(address, { headers: { "cf-connecting-ip": "203.0.113.1" } });
    await expect(browser.joinById("ZZZZ")).rejects.toMatchObject({
      code: 429,
      message: expect.stringContaining("Wait a minute"),
    });
    // Others still play, and the page still opens for everybody.
    expect((await ask("203.0.113.2", "create/lantern")).status).toBe(200);
    const page = await fetch(`${address}/health`, {
      headers: { "cf-connecting-ip": "203.0.113.1" },
    });
    expect(page.status).toBe(200);
  });

  it("refuses an address that opens many rooms", async () => {
    await tryCodes("203.0.113.3", JOINS_PER_MINUTE);
    expect((await ask("203.0.113.3", "create/lantern")).status).toBe(429);
  });

  it("does not let a client choose another address with a header", async () => {
    const answers = await tryCodes("203.0.113.4", JOINS_PER_MINUTE + 1, (count) => ({
      "x-forwarded-for": `198.51.100.${count}`,
      "x-real-ip": `198.51.100.${count}`,
    }));
    expect(answers.at(-1)).toBe(429);
  });

  it("lets a full group behind one router join, and join again a few times", async () => {
    const answers: number[] = [];
    for (let join = 0; join < CONFIG.maxPlayers * 5; join++) {
      answers.push((await ask("203.0.113.5", "joinOrCreate/lantern")).status);
    }
    expect(new Set(answers)).toEqual(new Set([200]));
  });

  it("has no limit away from the host, where no address is safe", async () => {
    vi.stubEnv("RENDER", undefined);
    expect(await tryCodes("203.0.113.6", JOINS_PER_MINUTE + 1)).not.toContain(429);
  });
});
