import { describe, expect, it, vi } from "vitest";
import { linkedIssue, requireAccepted, requireSeen } from "../../scripts/accepted-rules.mjs";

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

describe("requireSeen", () => {
  const HEAD = "b".repeat(40);
  const OLD = "a".repeat(40);
  const EARLY = "2026-12-29T01:20:00Z";
  const OK = "2026-12-29T01:22:00Z";
  const LATE = "2026-12-29T01:24:00Z";
  const LATER = "2026-12-29T01:30:00Z";

  /** The newest commit was pushed at this time. */
  const pushedAt = (timestamp: string) => ({
    head: HEAD,
    pushes: [
      { after: HEAD, timestamp },
      { after: OLD, timestamp: EARLY },
    ],
    reviews: [] as ReturnType<typeof review>[],
    human: "owner",
  });
  const review = (change: object = {}) => ({
    state: "COMMENTED",
    submittedAt: LATER as string | null,
    author: { login: "owner" } as { login: string } | null,
    commit: { oid: HEAD } as { oid: string } | null,
    ...change,
  });
  const lateWith = (change: object) => ({ ...pushedAt(LATE), reviews: [review(change)] });

  it("passes when the last commit came before the OK", () => {
    expect(() => requireSeen(pushedAt(EARLY), OK)).not.toThrow();
  });

  it("refuses a commit after the OK, or in the same second, and says what to do", () => {
    expect(() => requireSeen(pushedAt(LATE), OK)).toThrow("submit a new review on the newest");
    expect(() => requireSeen(pushedAt(OK), OK)).toThrow("pushed after the issue was accepted");
  });

  it("passes again after a person reviewed the new commit, or accepted again", () => {
    expect(() => requireSeen(lateWith({}), OK)).not.toThrow();
    expect(() => requireSeen(lateWith({ state: "APPROVED" }), OK)).not.toThrow();
    expect(() => requireSeen(pushedAt(LATE), LATER)).not.toThrow();
  });

  it.each([
    ["of an older commit", { commit: { oid: OLD } }],
    ["of no commit", { commit: null }],
    ["of somebody else", { author: { login: "stranger" } }],
    ["of nobody", { author: null }],
    ["from before the push", { submittedAt: OK }],
    ["that asks for changes", { state: "CHANGES_REQUESTED" }],
    ["that was dismissed", { state: "DISMISSED" }],
    ["that was not sent", { state: "PENDING", submittedAt: null }],
  ])("a review %s does not count", (_name, change) => {
    expect(() => requireSeen(lateWith(change), OK)).toThrow("submit a new review");
  });

  it("takes the last time when a commit was pushed twice", () => {
    const twice = pushedAt(EARLY);
    twice.pushes.unshift({ after: HEAD, timestamp: LATE }, { after: OLD, timestamp: LATE });
    expect(() => requireSeen(twice, OK)).toThrow("pushed after");
  });

  it.each([null, undefined, "", "yesterday", "2026", 5, "2026-99-99T99:99:99Z"])(
    "refuses when a time is %j",
    (time) => {
      const unread = time as string;
      expect(() => requireSeen(pushedAt(EARLY), time)).toThrow("does not say when");
      expect(() => requireSeen(pushedAt(unread), OK)).toThrow("does not say when");
      expect(() => requireSeen(lateWith({ submittedAt: time }), OK)).toThrow("does not say when");
    },
  );

  it("refuses when GitHub does not know the newest commit", () => {
    const { pushes, ...rest } = pushedAt(EARLY);
    expect(() => requireSeen({ ...rest, pushes: [] }, OK)).toThrow("does not say when");
    const onlyOld = pushes.filter(({ after }) => after === OLD);
    expect(() => requireSeen({ ...rest, pushes: onlyOld }, OK)).toThrow("does not say when");
  });
});
