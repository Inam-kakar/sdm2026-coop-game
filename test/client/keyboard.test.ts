import { ColyseusTestServer } from "@colyseus/testing";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { GameConnection } from "../../src/client/connect.ts";
import { inputOf, sendKeyboard, watchKeyboard } from "../../src/client/keyboard.ts";
import type { Input } from "../../src/game/input.ts";
import { server } from "../../src/server/index.ts";
import { freePort } from "../server/free-port.ts";

/** Node has no page, so this is the smallest element that knows if it is a text field. */
class FakeElement extends EventTarget {
  readonly field: boolean;
  constructor(field: boolean) {
    super();
    this.field = field;
  }
  closest() {
    return this.field ? this : null;
  }
}

function press(page: EventTarget, type: "keydown" | "keyup", code: string, more = {}) {
  const event = Object.assign(new Event(type, { cancelable: true }), { code });
  for (const [name, value] of Object.entries(more)) Object.defineProperty(event, name, { value });
  page.dispatchEvent(event);
  return event;
}

beforeEach(() => {
  vi.stubGlobal("Element", FakeElement);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("inputOf", () => {
  it.each([
    [["KeyW"], 0, -1],
    [["KeyA"], -1, 0],
    [["KeyS"], 0, 1],
    [["KeyD"], 1, 0],
    [["ArrowUp"], 0, -1],
    [["ArrowLeft"], -1, 0],
    [["ArrowDown"], 0, 1],
    [["ArrowRight"], 1, 0],
    [["KeyW", "KeyD"], 1, -1],
    [["ArrowDown", "ArrowLeft"], -1, 1],
    [["KeyA", "ArrowLeft"], -1, 0],
    [["KeyA", "KeyD"], 0, 0],
    [[], 0, 0],
    [["KeyQ"], 0, 0],
  ])("%j moves to %i, %i", (keys, x, y) => {
    expect(inputOf(new Set(keys))).toEqual({ move: { x, y }, act: false });
  });

  it.each(["KeyE", "Space"])("%s acts, also while walking", (key) => {
    expect(inputOf(new Set([key, "KeyD"]))).toEqual({ move: { x: 1, y: 0 }, act: true });
  });
});

describe("watchKeyboard", () => {
  function watch() {
    const page = new EventTarget();
    const inputs: Input[] = [];
    watchKeyboard(page, (input) => inputs.push(input));
    return { page, inputs };
  }

  it("tells every change once, also when the key repeats", () => {
    const { page, inputs } = watch();
    expect(press(page, "keydown", "ArrowUp").defaultPrevented).toBe(true);
    press(page, "keydown", "ArrowUp", { repeat: true });
    press(page, "keyup", "ArrowUp");
    expect(inputs).toEqual([
      { move: { x: 0, y: -1 }, act: false },
      { move: { x: 0, y: 0 }, act: false },
    ]);
  });

  it("releases all keys when the window loses the focus", () => {
    const { page, inputs } = watch();
    press(page, "keydown", "KeyD");
    press(page, "keydown", "Space");
    page.dispatchEvent(new Event("blur"));
    expect(inputs.at(-1)).toEqual({ move: { x: 0, y: 0 }, act: false });
    expect(inputs).toHaveLength(3);
  });

  it("leaves the keys of a text field and of a button alone", () => {
    const { page, inputs } = watch();
    const event = press(page, "keydown", "KeyD", { target: new FakeElement(true) });
    press(page, "keyup", "KeyD", { target: new FakeElement(true) });
    expect(event.defaultPrevented).toBe(false);
    expect(inputs).toEqual([]);

    press(page, "keydown", "KeyD", { target: new FakeElement(false) });
    expect(inputs).toHaveLength(1);
  });

  it("releases a key that goes up inside of a text field", () => {
    const { page, inputs } = watch();
    press(page, "keydown", "KeyD");
    press(page, "keyup", "KeyD", { target: new FakeElement(true) });
    expect(inputs.at(-1)?.move).toEqual({ x: 0, y: 0 });
  });

  it.each(["ctrlKey", "metaKey", "altKey"])("leaves a command with %s to the browser", (name) => {
    const { page, inputs } = watch();
    expect(press(page, "keydown", "KeyS", { [name]: true }).defaultPrevented).toBe(false);
    expect(inputs).toEqual([]);
  });
});

describe("sendKeyboard", () => {
  let colyseus: ColyseusTestServer;
  beforeAll(async () => {
    await server.listen(await freePort());
    colyseus = new ColyseusTestServer(server);
  });
  afterAll(() => colyseus.shutdown());

  it("moves the own player on the real server, and sends nothing but the input", async () => {
    const a: GameConnection = await colyseus.sdk.joinOrCreate("lantern");
    const b = await colyseus.sdk.joinById(a.roomId);
    a.send("start");
    const own = () => a.state.players.get(a.sessionId);
    await vi.waitFor(() => expect(own()).toBeDefined(), { timeout: 5000 });
    const page = new EventTarget();
    sendKeyboard(page, a);
    const start = own()?.y ?? 0;

    press(page, "keydown", "KeyW");
    await vi.waitFor(() => expect(own()?.y).toBeLessThan(start - 0.2), { timeout: 5000 });
    expect(own()?.facingY).toBe(-1);
    expect(Object.keys(a.input().data.toJSON()).sort()).toEqual(["act", "x", "y"]);

    press(page, "keyup", "KeyW");
    await vi.waitFor(
      async () => {
        const before = own()?.y;
        await new Promise((resolve) => setTimeout(resolve, 200));
        expect(own()?.y).toBe(before);
      },
      { timeout: 5000 },
    );
    await Promise.all([a.leave(), b.leave()]);
  });
});
