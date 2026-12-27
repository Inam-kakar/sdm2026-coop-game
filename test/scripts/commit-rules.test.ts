import { describe, expect, it } from "vitest";
import {
  checkBranch,
  checkMessage,
  checkPullRequest,
  referencedIssues,
} from "../../scripts/commit-rules.mjs";

const good = "feat: add room codes\n\nFriends can join fast.\n\nRefs #12\n";

describe("checkMessage", () => {
  it.each([
    ["a plain message", good],
    ["a scope", "fix(server): free the code\n\nRefs #12"],
    ["a breaking change", "feat!: new room format\n\nRefs #12"],
    ["Windows line endings", good.replaceAll("\n", "\r\n")],
    ["a trailer after the reference", `${good}\nCo-Authored-By: Someone <a@example.com>`],
  ])("accepts %s", (_name, message) => {
    expect(checkMessage(message)).toEqual([]);
  });

  it.each([
    ["no type", "add room codes\n\nRefs #12"],
    ["an unknown type", "feature: add room codes\n\nRefs #12"],
    ["a capital type", "Feat: add room codes\n\nRefs #12"],
    ["no text after the type", "feat: \n\nRefs #12"],
    ["no reference", "feat: add room codes"],
    ["a reference inside a sentence", "feat: add room codes\n\nThis refs #12 and more"],
    ["a reference in the first line", "feat: add room codes Refs #12"],
    ["a reference without a number", "feat: add room codes\n\nRefs #"],
    ["a very long first line", `feat: ${"a".repeat(100)}\n\nRefs #12`],
    ["nothing at all", ""],
  ])("rejects %s", (_name, message) => {
    expect(checkMessage(message)).not.toEqual([]);
  });
});

describe("referencedIssues", () => {
  it("finds every reference on its own line", () => {
    expect(referencedIssues("fix: a\n\nRefs #3\nRefs #45")).toEqual([3, 45]);
  });
});

describe("checkBranch", () => {
  it("reads the issue number", () => {
    expect(checkBranch("feat/12-room-codes")).toEqual({ issue: 12, problems: [] });
  });

  it.each(["main", "feat/room-codes", "12-room-codes", "feat/12", "feat/12-", "Feat/12-codes"])(
    "rejects %s",
    (name) => {
      expect(checkBranch(name).problems).toHaveLength(1);
    },
  );
});

describe("checkPullRequest", () => {
  const commit = (message: string) => ({ sha: "0123456789abcdef", message });

  it("accepts good commits on a good branch", () => {
    expect(checkPullRequest("feat/12-room-codes", [commit(good)])).toEqual([]);
  });

  it("names the commit that is wrong", () => {
    const problems = checkPullRequest("feat/12-room-codes", [commit(good), commit("oops")]);
    expect(problems).toHaveLength(2);
    expect(problems[0]).toContain('0123456 "oops"');
  });

  it("needs a commit for the issue in the branch name", () => {
    expect(checkPullRequest("feat/13-other", [commit(good)])).toHaveLength(1);
  });

  it("fails when there is nothing to check", () => {
    expect(checkPullRequest("feat/12-room-codes", [])).not.toEqual([]);
  });
});
