import { execFileSync, spawnSync } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { claudeAgent, type Job, type Report } from "../../evals/claude.mjs";
import { cleanEnvironment, NO_TOKEN } from "../../evals/copy.mjs";
import { findTask, runCheck, runEval, withoutSecrets } from "../../evals/runner.mjs";

const example = fileURLToPath(new URL("example-task", import.meta.url));
const fake = fileURLToPath(new URL("fake-claude.mjs", import.meta.url));
const PLAY = "\n## Play\n\nnpm install\nnpm run dev\n";
const NORMAL: Report = {
  ended: "normally",
  reason: null,
  model: "fake",
  version: null,
  turns: null,
  costUsd: null,
  lastMessage: null,
};

// Every run starts about ten git programs. That is slow on Windows, and many times slower on a
// busy computer, also in beforeAll.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const GIT_CONFIG = `
[user]
  name = Test
  email = test@example.com
[commit]
  gpgsign = false
[remote "origin"]
  url = https://example.com/real.git
`;

let folder: string;
let repository: string;
let resultsFolder: string;
let log: string[];

/** Writes a file of the test repository, or any other one, and makes its folder. */
function write(path: string, text: string) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

/** Git without the settings of a repository around it. */
function git(cwd: string, ...args: string[]) {
  const entries = Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_"));
  const env = Object.fromEntries(entries);
  return execFileSync("git", args, { cwd, env, encoding: "utf8", stdio: "pipe" }).trim();
}

/** Runs the example task with a fake agent and without npm ci. */
function run(
  agent: (job: Job) => Promise<Report>,
  options: { task?: string; keep?: boolean } = {},
) {
  return runEval({
    taskFolder: options.task ?? example,
    repository,
    resultsFolder,
    agent,
    model: "sonnet",
    timeLimit: 20_000,
    keep: options.keep,
    install: () => {},
    log: (line) => log.push(line),
  });
}

/** Makes a task whose check has this code. */
function taskWithCheck(name: string, code: string) {
  const task = join(folder, name);
  write(join(task, "task.md"), "Do it.");
  write(join(task, "check.mjs"), code);
  return task;
}

const saved = () => (existsSync(resultsFolder) ? readdirSync(resultsFolder) : []);

beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), "eval-test-"));
  repository = join(folder, "repository");
  resultsFolder = join(folder, "results");
  write(join(repository, "README.md"), "# Game\n");
  write(join(repository, "evals/secret/check.mjs"), "// the answer");
  write(join(repository, "test/evals/secret.test.ts"), "// the answer");
  git(repository, "init", "--initial-branch=main");
  // One file instead of four more starts of git.
  appendFileSync(join(repository, ".git/config"), GIT_CONFIG);
  git(repository, "add", "--all");
  git(repository, "commit", "-m", "the old history");
});
beforeEach(() => {
  log = [];
  rmSync(resultsFolder, { recursive: true, force: true });
});
afterAll(() => rmSync(folder, { recursive: true, force: true, maxRetries: 10 }));

describe("the result", () => {
  it("is passed when the agent solves the task, and holds what really happened", async () => {
    const { result, file } = await run(claudeAgent([process.execPath, fake, "solves"]));
    expect(result.passed).toBe(true);
    expect(result.problemsBefore).toHaveLength(3);
    expect(result.problemsAfter).toEqual([]);
    expect(result.changedFiles).toEqual(["README.md"]);
    expect(result.commit).toBe(git(repository, "rev-parse", "HEAD"));
    expect(result.agent).toMatchObject({
      model: "fake-model-1",
      requestedModel: "sonnet",
      version: "0.0.0 (fake)",
      turns: 3,
      costUsd: 0.5,
    });
    // The fake agent repeats the first line that it got on stdin.
    expect(result.agent.lastMessage).toContain("I read: Add a section");
    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual(result);
    expect(saved()[0]).toMatch(/^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\dZ-example-task\.json$/);
  });

  it("is failed, and saved, when the agent does nothing", async () => {
    const { result } = await run(async () => NORMAL);
    expect(result.passed).toBe(false);
    expect(result.problemsAfter).toEqual(result.problemsBefore);
    expect(result.changedFiles).toEqual([]);
    expect(saved()).toHaveLength(1);
  });

  it.each(["crashed", "timed out", "did not start"] as const)(
    "is failed, and saved, when the agent %s, also with the work done",
    async (ended) => {
      const { result } = await run(async ({ copy }) => {
        appendFileSync(join(copy, "README.md"), PLAY);
        return { ...NORMAL, ended };
      });
      expect(result.problemsAfter).toEqual([]);
      expect(result.passed).toBe(false);
      expect(saved()).toHaveLength(1);
    },
  );

  it("lists committed and new files", async () => {
    const { result } = await run(async ({ copy, env }) => {
      write(join(copy, "committed.txt"), "a");
      execFileSync("git", ["add", "--all"], { cwd: copy, env });
      execFileSync("git", ["commit", "-qm", "work"], { cwd: copy, env });
      write(join(copy, "new.txt"), "b");
      return NORMAL;
    });
    expect(result.changedFiles).toEqual(["committed.txt", "new.txt"]);
  });

  it("holds no token and no home folder", async () => {
    const token = `ghp_${"a".repeat(36)}`;
    const lastMessage = `${token} is in ${join(homedir(), "x")}`;
    const { file } = await run(async () => ({ ...NORMAL, lastMessage }));
    const text = readFileSync(file, "utf8");
    expect(text).not.toContain(token);
    expect(text).toContain("<token> is in ~");
    expect(withoutSecrets(homedir().replaceAll("\\", "/"))).toBe("~");
  });

  it("is not saved when claude is not logged in", async () => {
    const agent = claudeAgent([process.execPath, fake, "not logged in"]);
    await expect(run(agent)).rejects.toThrow("Not logged in");
    expect(saved()).toEqual([]);
  });
});

describe("a check that says nothing", () => {
  it.each([
    ["passes from the start", "export const check = () => [];", "can't fail"],
    ["throws", "export function check() { throw new Error('oh no'); }", "oh no"],
  ])("stops before the agent when it %s", async (name, code, message) => {
    let started = false;
    const agent = async () => {
      started = true;
      return NORMAL;
    };
    const task = taskWithCheck(name.replaceAll(" ", "-"), code);
    await expect(run(agent, { task })).rejects.toThrow(message);
    expect(started).toBe(false);
    expect(saved()).toEqual([]);
  });

  it("is not a failed agent when it throws only after the work", async () => {
    const code = `import { existsSync } from "node:fs";
      export async function check(copy) {
        if (existsSync(copy + "/done")) throw new Error("late");
        return ["not done"];
      }`;
    const agent = async ({ copy }: Job) => {
      write(join(copy, "done"), "");
      return NORMAL;
    };
    await expect(run(agent, { task: taskWithCheck("late", code) })).rejects.toThrow("late");
    expect(saved()).toEqual([]);
  });

  it.each([
    ["no-list", "export const check = () => true;", "list of texts"],
    ["no-function", "export {};", "a function named check"],
    ["exit", "export const check = () => process.exit(0);", "The check is broken"],
  ])("is broken with %s", async (name, code, message) => {
    const file = join(taskWithCheck(name, code), "check.mjs");
    await expect(runCheck(file, folder, process.env)).rejects.toThrow(message);
  });
});

describe("a task with a setup", () => {
  const CHECK = "export const check = () => ['never done'];";
  function taskWithSetup(name: string, code: string) {
    const task = taskWithCheck(name, CHECK);
    write(join(task, "setup.mjs"), code);
    return task;
  }

  it("changes the copy before the first commit, so it is not work of the agent", async () => {
    const code = `import { writeFileSync } from "node:fs";
      export const setup = async (copy) => writeFileSync(copy + "/planted.txt", "x");`;
    let files: string[] = [];
    let history = "";
    const agent = async ({ copy }: Job) => {
      files = readdirSync(copy);
      history = git(copy, "log", "--format=%s");
      return NORMAL;
    };
    const { result } = await run(agent, { task: taskWithSetup("planted", code) });
    expect(files).toContain("planted.txt");
    expect(history).toBe("chore: first commit");
    expect(result.changedFiles).toEqual([]);
  });

  it.each([
    ["has-no-function", "export {};", "a function named setup"],
    ["throws-in-setup", "export function setup() { throw new Error('no place'); }", "no place"],
  ])("stops before the agent when it %s", async (name, code, message) => {
    let started = false;
    const agent = async () => {
      started = true;
      return NORMAL;
    };
    await expect(run(agent, { task: taskWithSetup(name, code) })).rejects.toThrow(message);
    expect(started).toBe(false);
    expect(saved()).toEqual([]);
  });
});

describe("the copy", () => {
  const tool = (job: Job, program: string, ...args: string[]) =>
    spawnSync(program, args, { cwd: job.copy, env: job.env, encoding: "utf8" });

  /** What an agent sees that looks around. One run is enough for all these tests. */
  function look(job: Job) {
    return {
      copy: job.copy,
      files: readdirSync(job.copy, { recursive: true }).map(String),
      history: tool(job, "git", "log", "--all", "--format=%s").stdout.trim(),
      remotes: tool(job, "git", "remote").stdout,
      helper: tool(job, "git", "config", "--get-all", "credential.helper"),
      // Only the exit code, because in the bad case the output is a real token.
      ghToken: tool(job, "gh", "auth", "token").status,
      env: job.env,
    };
  }
  let seen: ReturnType<typeof look>;
  let warnings: string;

  beforeAll(async () => {
    log = [];
    write(join(repository, "uncommitted.txt"), "x");
    await run(async (job) => {
      seen = look(job);
      return NORMAL;
    });
    rmSync(join(repository, "uncommitted.txt"));
    warnings = log.join("\n");
  });

  it("is outside the repository and holds the last commit without the evals", () => {
    expect(seen.copy.startsWith(repository)).toBe(false);
    expect(seen.files).toContain("README.md");
    expect(seen.files).not.toContain("uncommitted.txt");
    expect(seen.files).not.toContain("evals");
    expect(seen.files.join("\n")).not.toContain("secret");
    expect(warnings).toContain("uncommitted changes");
  });

  it("has one commit, no old history and no remote", () => {
    expect(seen.history).toBe("chore: first commit");
    expect(seen.remotes).toBe("");
  });

  it("has no credential helper of git", () => {
    // Git answers 1 for "not set". Anything else is a helper or a broken question.
    expect(seen.helper).toMatchObject({ status: 1, stdout: "" });
  });

  it("has no login and no token of gh", () => {
    expect(seen.ghToken).not.toBe(0);
    expect(seen.env).toMatchObject({ GH_TOKEN: NO_TOKEN, GITHUB_TOKEN: NO_TOKEN });
    // Without the text above, gh answers with the login from the keyring of the human.
    const asked = spawnSync("gh", ["auth", "token", "--hostname", "github.com"], {
      env: seen.env,
      encoding: "utf8",
    });
    expect(asked.stdout?.trim() === NO_TOKEN).toBe(true);
  });

  it("is deleted at the end, and kept when somebody asks for it", async () => {
    expect(existsSync(dirname(seen.copy))).toBe(false);
    let copy = "";
    const agent = async (job: Job) => {
      copy = job.copy;
      return NORMAL;
    };
    await run(agent, { keep: true });
    expect(existsSync(copy)).toBe(true);
    expect(log.join("\n")).toContain(copy);
    expect(log.join("\n")).not.toContain("uncommitted changes");
    rmSync(dirname(copy), { recursive: true, force: true, maxRetries: 10 });
  });
});

it("the environment of an agent has no token and no way back", () => {
  const place = mkdtempSync(join(folder, "env-"));
  const secrets = { GH_TOKEN: "x", GITHUB_TOKEN: "x", gh_token: "x", GIT_DIR: "x", INIT_CWD: "x" };
  const session = { CLAUDE_CODE_SIMPLE: "1", CLAUDE_CODE_OAUTH_TOKEN: "login" };
  const Path = [join(repository, "node_modules/.bin"), "other"].join(delimiter);
  const env = cleanEnvironment(place, repository, { ...secrets, ...session, Path, HOME: "h" });
  expect(Object.values(env)).not.toContain("x");
  expect(env).not.toHaveProperty("CLAUDE_CODE_SIMPLE");
  expect(env).toMatchObject({ Path: "other", HOME: "h", CLAUDE_CODE_OAUTH_TOKEN: "login" });
  expect(readdirSync(env.GH_CONFIG_DIR ?? "")).toEqual([]);
  expect(readFileSync(env.GIT_CONFIG_GLOBAL ?? "", "utf8")).not.toContain("credential");
});

it("finds a task by name and by path, and refuses a folder without a check", () => {
  expect(findTask("example-task", dirname(example))).toBe(example);
  expect(findTask(example, folder)).toBe(example);
  expect(() => findTask("nothing-here", folder)).toThrow("No task.md and check.mjs");
});
