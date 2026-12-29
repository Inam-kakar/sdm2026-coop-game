import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const hooks = fileURLToPath(new URL("../../.githooks", import.meta.url));

// One push starts about ten programs, and npm is one of them. A busy Windows computer needs much
// longer for that than the normal limit of 5 seconds.
const LIMIT = 60_000;

// It passes only without the variables that git gives to a hook.
const PASSING = `node -e "process.exit(Object.keys(process.env).filter((n) => /^GIT_/.test(n)).length)"`;
const FAILING = `node -e "process.exit(1)"`;

// Written into the file at once, because every start of git costs time.
const GIT_CONFIG = `
[user]
  name = Test
  email = test@example.com
[commit]
  gpgsign = false
[remote "origin"]
  url = ../remote
`;

// Real pushes to a real, empty repository in the next folder. The test repository has a
// package.json of its own, so its "npm run check" is short and does what the test needs.
describe("the pre-push hook", { timeout: LIMIT }, () => {
  let folder: string;
  let work: string;

  /** Runs git in the test repository, without settings from the repository around it. */
  function git(...args: string[]) {
    const env = Object.fromEntries(
      Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
    );
    // Every branch is a file then, see "arrived". Git before 2.45 always does that and does not know
    // the option --ref-format, but it ignores a variable that it does not know.
    env.GIT_DEFAULT_REF_FORMAT = "files";
    return spawnSync("git", args, { cwd: work, env, encoding: "utf8" });
  }
  function must(...args: string[]) {
    const { status, stderr } = git(...args);
    expect(status, `git ${args.join(" ")}: ${stderr}`).toBe(0);
  }
  /** Makes a branch with one commit, whose package.json has these scripts. */
  function branch(name: string, scripts: object) {
    must("switch", "-c", name);
    writeFileSync(join(work, "package.json"), JSON.stringify({ scripts }));
    must("add", "package.json");
    must("commit", "-m", name);
  }
  /** Looks at the file of the branch or tag, because one more git costs time. */
  const arrived = (ref: string) => existsSync(join(folder, "remote", ref));

  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), "push-"));
    work = join(folder, "work");
    mkdirSync(work);
    must("init", "--initial-branch=main");
    must("init", "--bare", "../remote");
    appendFileSync(join(work, ".git/config"), GIT_CONFIG);
    branch("broken", {});
    branch("failing", { check: FAILING });
    branch("passing", { check: PASSING });
    // This one is there before the hook is on, so that a test can delete it.
    must("push", "origin", "passing:old");
    must("config", "core.hooksPath", hooks);
  }, LIMIT);
  afterAll(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5 }));

  it("lets a branch through when the check passes, also in a worktree", () => {
    must("worktree", "add", "--detach", "../worktree", "passing");
    must("-C", "../worktree", "push", "origin", "HEAD:refs/heads/good");
    expect(arrived("refs/heads/good")).toBe(true);
  });

  it.each([
    ["fails", "failing"],
    ["can't start", "broken"],
  ])("stops a branch when the check %s", (_name, name) => {
    must("switch", name);
    const { status, stderr } = git("push", "origin", name);
    expect(status).not.toBe(0);
    expect(stderr).toContain("npm run check failed or could not start");
    expect(arrived(`refs/heads/${name}`)).toBe(false);
  });

  it("stops a branch when a file has no commit", () => {
    must("switch", "passing");
    writeFileSync(join(work, "new.txt"), "forgotten");
    const { status, stderr } = git("push", "origin", "HEAD:refs/heads/dirty");
    rmSync(join(work, "new.txt"));
    expect(status).not.toBe(0);
    expect(stderr).toContain("changes without a commit");
    expect(arrived("refs/heads/dirty")).toBe(false);
  });

  it("stops a commit that is not checked out, also when a tag goes with it", () => {
    must("switch", "passing");
    must("tag", "v2");
    const { status, stderr } = git("push", "origin", "v2", "failing:other");
    expect(status).not.toBe(0);
    expect(stderr).toContain("not checked out here");
    expect(arrived("refs/heads/other")).toBe(false);
  });

  it("deletes a branch and pushes a tag without the check", () => {
    must("switch", "failing");
    must("tag", "v1");
    must("push", "origin", ":old", "v1");
    expect(arrived("refs/heads/old")).toBe(false);
    expect(arrived("refs/tags/v1")).toBe(true);
  });
});
