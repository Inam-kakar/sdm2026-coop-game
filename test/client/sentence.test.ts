import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type GameConnection, joinProblem, joinRoom } from "../../src/client/connect.ts";
import { ENDED, JOINING, LOST, lobbyText, watchSentence } from "../../src/client/sentence.ts";
import { freePort } from "../server/free-port.ts";

const SERVER = new URL("../../src/server/index.ts", import.meta.url).href;
const NEW_ROOM = { name: "", code: null };
const NO_ANSWER = joinProblem(undefined, null);

// The real server in a process of its own, so a test can stop it in the hard way: nobody says
// goodbye, as when the computer of the server goes off.
describe("the sentence on the page when the server stops", () => {
  let server: ChildProcess;

  beforeEach(async () => {
    const port = await freePort();
    const code = `const { server } = await import("${SERVER}"); await server.listen(${port}); console.log("ready");`;
    server = spawn(process.execPath, ["--input-type=module", "-e", code], {
      stdio: ["ignore", "pipe", "inherit"],
    });
    let output = "";
    server.stdout?.on("data", (data) => {
      output += data;
    });
    await vi.waitFor(() => expect(output).toContain("ready"), { timeout: 15_000 });
    vi.stubGlobal("window", { location: { origin: `http://localhost:${port}` } });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "info").mockImplementation(() => {});
    // Vitest stops this after 10 seconds, but a busy computer may need the 15 seconds from above.
  }, 20_000);

  afterEach(async () => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    await stop();
  });

  async function stop() {
    if (server.exitCode !== null || server.signalCode !== null) return;
    const gone = once(server, "exit");
    server.kill("SIGKILL");
    await gone;
  }

  /** Collects every new sentence of a room. */
  function watch(room: GameConnection) {
    const sentences: string[] = [];
    watchSentence(room, (sentence) => {
      if (sentences.at(-1) !== sentence) sentences.push(sentence);
    });
    return sentences;
  }

  async function expectGone(sentences: string[]) {
    await vi.waitFor(() => expect([LOST, ENDED]).toContain(sentences.at(-1)), { timeout: 5000 });
  }

  it("before the page asks for a room", async () => {
    await stop();
    const error = await joinRoom(NEW_ROOM).catch((error) => error);
    expect(joinProblem(error, null)).toBe(NO_ANSWER);
  });

  it("while the page joins, after the server promised a seat", async () => {
    const { fetch } = globalThis;
    vi.stubGlobal("fetch", async (...request: Parameters<typeof fetch>) => {
      const answer = await fetch(...request);
      const body = await answer.text();
      await stop();
      return new Response(body, answer);
    });
    const error = await joinRoom(NEW_ROOM).catch((error) => error);
    expect(server.signalCode).toBe("SIGKILL");
    expect(joinProblem(error, null)).toBe(NO_ANSWER);
  });

  it("before the first state", async () => {
    const room = await joinRoom(NEW_ROOM);
    // The state may already be on its way, so the page must not get it.
    room.connection.events.onmessage = () => {};
    const sentences = watch(room);
    expect(sentences).toEqual([JOINING]);
    await stop();
    await expectGone(sentences);
    expect(sentences.filter((sentence) => ![JOINING, LOST, ENDED].includes(sentence))).toEqual([]);
  });

  it("while the team waits in the lobby", async () => {
    const room = await joinRoom(NEW_ROOM);
    const sentences = watch(room);
    await vi.waitFor(() => expect(sentences).toEqual([JOINING, lobbyText(room)]), {
      timeout: 5000,
    });
    expect(sentences.at(-1)).toContain(room.roomId);
    await stop();
    await expectGone(sentences);
  });

  it("during a round", async () => {
    const first = await joinRoom(NEW_ROOM);
    const second = await joinRoom({ name: "", code: first.roomId });
    const both = [watch(first), watch(second)];
    await vi.waitFor(() => expect(first.state.seats?.size).toBe(2), { timeout: 5000 });
    first.send("start");
    for (const sentences of both) {
      await vi.waitFor(() => expect(sentences.at(-1)).toBe(""), { timeout: 5000 });
    }
    await stop();
    for (const sentences of both) await expectGone(sentences);
  });
});
