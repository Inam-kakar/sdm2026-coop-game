import { describe, expect, it, vi } from "vitest";
import { linkedIssue, requireAccepted } from "../../scripts/accepted-rules.mjs";

describe("linkedIssue", () => {
  it.each(["Closes #12", "closes #12\n\nMore text", "Fixes #12", "Closes #12, closes #12"])(
    "finds the issue in %j",
    (body) => {
      expect(linkedIssue(body)).toBe(12);
    },
  );

  it.each([
    ["nothing", ""],
    ["the empty template", "Closes #\n\n## What changed"],
    ["only a mention", "See #12"],
    ["a comment nobody sees", "<!-- Closes #12 -->"],
    ["a comment that never ends", "<!-- Closes #12"],
    ["two issues", "Closes #12\nCloses #13"],
  ])("refuses %s", (_name, body) => {
    expect(() => linkedIssue(body)).toThrow();
  });
});

describe("requireAccepted", () => {
  const pullRequest = { body: "Closes #12", branch: "feat/12-room-codes" };

  it("passes when the issue is Accepted", () => {
    expect(requireAccepted(pullRequest, () => "Accepted")).toBe(12);
  });

  it.each(["Backlog", "In progress", "QA", "Done", "accepted", "", null, undefined, true, {}])(
    "refuses the status %j",
    (status) => {
      expect(() => requireAccepted(pullRequest, () => status)).toThrow("has to accept it first");
    },
  );

  it("refuses when the board can't be read", () => {
    const broken = () => {
      throw new Error("Bad credentials");
    };
    expect(() => requireAccepted(pullRequest, broken)).toThrow("Bad credentials");
  });

  it("refuses an accepted issue that belongs to another branch", () => {
    const readStatus = vi.fn(() => "Accepted");
    const borrowed = { body: "Closes #2", branch: "feat/12-room-codes" };
    expect(() => requireAccepted(borrowed, readStatus)).toThrow("the branch is");
    expect(readStatus).not.toHaveBeenCalled();
  });

  it.each([
    ["no description", { body: null, branch: "feat/12-room-codes" }],
    ["no branch", { body: "Closes #12", branch: undefined }],
    ["a branch without a number", { body: "Closes #12", branch: "room-codes" }],
  ])("refuses a pull request with %s", (_name, broken) => {
    expect(() => requireAccepted(broken, () => "Accepted")).toThrow();
  });
});
