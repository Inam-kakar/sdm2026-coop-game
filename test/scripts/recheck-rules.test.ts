import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { neverStarted, newestPerEvent } from "../../scripts/recheck-rules.mjs";

const run = (id: number, event: string) => ({
  id,
  event,
  status: "completed",
  conclusion: "failure",
  html_url: "",
});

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

describe("neverStarted", () => {
  it.each([
    ["startup_failure", true],
    ["failure", false],
    ["success", false],
    [null, false],
  ])("a run with the result %s: %s", (conclusion, expected) => {
    expect(neverStarted({ ...run(1, "pull_request_target"), conclusion })).toBe(expected);
  });
});

describe("the workflow of the gate", () => {
  const file = new URL("../../.github/workflows/issue-accepted.yml", import.meta.url);
  const lines = readFileSync(file, "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim());

  it("is taken from main", () => {
    expect(lines).toContain("pull_request_target:");
  });

  it("checks out main and nothing from the pull request", () => {
    const refs = lines.filter((line) => /^(ref|repository):/.test(line));
    expect(refs).toEqual(["ref: main"]);
    expect(lines.filter((line) => /actions\/checkout@/.test(line))).toHaveLength(1);
    expect(lines.filter((line) => /head\.|head_ref/.test(line))).toEqual([]);
  });

  it("can't be skipped", () => {
    expect(lines.filter((line) => /^(- )?(if|continue-on-error):/.test(line))).toEqual([]);
  });
});
