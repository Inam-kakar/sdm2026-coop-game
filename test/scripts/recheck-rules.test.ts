import { describe, expect, it } from "vitest";
import { newestPerEvent } from "../../scripts/recheck-rules.mjs";

const run = (id: number, event: string) => ({ id, event, status: "completed", html_url: "" });

describe("newestPerEvent", () => {
  it("takes the newest run of each event", () => {
    const runs = [
      run(1, "pull_request"),
      run(4, "pull_request_target"),
      run(3, "pull_request"),
      run(2, "pull_request_target"),
    ];
    expect(newestPerEvent(runs).map(({ id }) => id)).toEqual([4, 3]);
  });

  it("works with only one event, and leaves out all others", () => {
    expect(newestPerEvent([run(1, "pull_request"), run(2, "push")])).toEqual([
      run(1, "pull_request"),
    ]);
    expect(newestPerEvent([])).toEqual([]);
  });
});
