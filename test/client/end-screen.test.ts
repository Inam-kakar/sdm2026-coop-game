import { describe, expect, it } from "vitest";
import { endView } from "../../src/client/end-screen.ts";

const RESULT = {
  won: true,
  reason: "shards",
  shardsDelivered: 4,
  shardsNeeded: 4,
  seconds: 93.4,
  freezes: 2,
  rescues: 1,
};

describe("endView", () => {
  it("says that the team won and why", () => {
    const { title, reason } = endView(RESULT);
    expect(title).toBe("You brought the light home");
    expect(reason).toContain("shards are home");
  });

  it.each([
    ["time", "over"],
    ["frozen", "frozen"],
  ])("says that the team lost because of %s", (reason, word) => {
    const view = endView({ ...RESULT, won: false, reason });
    expect(view.title).toBe("The night won");
    expect(view.reason).toContain(word);
  });

  it("sums up the round of the whole team", () => {
    expect(endView(RESULT).summary).toEqual([
      "4 of 4 shards delivered",
      "93 seconds on the island",
      "Frozen 2 times, thawed once",
    ]);
  });
});
