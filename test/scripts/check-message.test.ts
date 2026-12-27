import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const GOOD = "feat: add room codes\n\nRefs #12";
const hooks = fileURLToPath(new URL("../../.githooks", import.meta.url));

// Real commits in a real, empty repository, because only git decides if a hook counts.
describe("the commit-msg hook", () => {
  let folder: string;

  /** Runs git in the test repository, without settings from the repository around it. */
  function git(...args: string[]) {
    const env = Object.fromEntries(
      Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
    );
    return spawnSync("git", args, { cwd: folder, env, encoding: "utf8" });
  }
  const commit = (message: string) => git("commit", "--allow-empty", "-m", message);
  const count = () => Number(git("rev-list", "--count", "HEAD").stdout);

  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), "hook-"));
    git("init", "--initial-branch=main");
    git("config", "user.name", "Test");
    git("config", "user.email", "test@example.com");
    git("config", "commit.gpgsign", "false");
    git("config", "core.hooksPath", hooks);
    expect(commit(GOOD).status).toBe(0);
  });
  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  it.each([
    ["no type", "Add room codes\n\nRefs #12", "the first line must look like"],
    ["no issue", "feat: add room codes", "the issue is missing"],
    ["the issue in a sentence", "feat: add codes\n\nThis Refs #12 too", "the issue is missing"],
  ])("refuses a message with %s", (_name, message, reason) => {
    const before = count();
    const { status, stderr } = commit(message);
    expect(status).not.toBe(0);
    expect(stderr).toContain(reason);
    expect(count()).toBe(before);
  });

  it("does not take a comment of the editor for the message", () => {
    writeFileSync(join(folder, "message"), "# Please write a message\nfeat: x\n\n# Refs #12\n");
    const { status, stderr } = git("commit", "--allow-empty", "--cleanup=strip", "-F", "message");
    expect(status).not.toBe(0);
    expect(stderr).toContain("the issue is missing");
    expect(stderr).not.toContain("the first line");
  });

  it("lets a merge commit through", () => {
    // Two commits with the same text in the same second are one commit. Then nothing is merged.
    git("switch", "-c", "other");
    expect(commit("feat: work on the branch\n\nRefs #12").status).toBe(0);
    git("switch", "main");
    expect(commit("feat: work on main\n\nRefs #12").status).toBe(0);
    expect(git("merge", "--no-ff", "other").status).toBe(0);
    expect(git("log", "-1", "--format=%s").stdout).toContain("Merge branch");
  });
});

it("npm install turns the hook on", () => {
  const { scripts } = JSON.parse(
    readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
  );
  expect(scripts.prepare).toContain("git config core.hooksPath .githooks");
});
