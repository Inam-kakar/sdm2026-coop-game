import { ColyseusTestServer } from "@colyseus/testing";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { server } from "../../src/server/index.ts";
import * as roomState from "../../src/server/room-state.ts";
import { freePort } from "./free-port.ts";

// Keeps the real function and only counts its calls.
vi.mock(import("../../src/server/room-state.ts"), { spy: true });

let colyseus: ColyseusTestServer;

beforeAll(async () => {
  await server.listen(await freePort());
  colyseus = new ColyseusTestServer(server);
});

afterAll(() => colyseus.shutdown());

it("sends both players the same island, once for each round", async () => {
  const a = await colyseus.sdk.joinOrCreate<roomState.RoomState>("lantern");
  const b = await colyseus.sdk.joinById<roomState.RoomState>(a.roomId);
  expect(vi.mocked(roomState.copyIsland)).not.toHaveBeenCalled();
  a.send("start");
  await vi.waitFor(() => expect(b.state.ground).toContain("#"), { timeout: 5000 });
  await vi.waitFor(() => expect(a.state.ground).toBe(b.state.ground), { timeout: 5000 });
  expect(b.state.ground.split("\n")[Math.floor(b.state.lighthouseY)]).toContain(".");

  const copies = vi.mocked(roomState.copyIsland).mock.calls.length;
  const steps = vi.mocked(roomState.copyRound).mock.calls.length;
  await vi.waitFor(
    () => expect(vi.mocked(roomState.copyRound).mock.calls.length).toBeGreaterThan(steps + 5),
    { timeout: 5000 },
  );
  // One when the round started. The steps in between added none.
  expect(copies).toBe(1);
  expect(vi.mocked(roomState.copyIsland).mock.calls.length).toBe(copies);
});
