import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { cleanEnvironment } from "../../evals/copy.mjs";
import { check, tryNumber, tryRule } from "../../evals/new-game-rule/check.mjs";

const root = (path: string) => fileURLToPath(new URL(`../../${path}`, import.meta.url));
const RULE = "src/game/rules/fall-asleep.ts";
const TEST = "test/game/rules/fall-asleep.test.ts";
const LIST = "src/game/step.ts";

// A whole check starts the tests of the copy four times, and that is slow on Windows.
vi.setConfig({ testTimeout: 120_000, hookTimeout: 60_000 });

const SOLUTION = `import { CONFIG } from "../config.ts";
import { direction, type Inputs } from "../input.ts";
import type { Game } from "../state.ts";

/** Players who press nothing for a while fall asleep. Any key wakes them up. */
export function fallAsleep(game: Game, inputs: Inputs, seconds: number) {
  for (const player of game.players) {
    const input = inputs.get(player.id);
    const busy = player.frozen || direction(input) !== null || input?.act === true;
    player.idleSeconds = busy ? 0 : player.idleSeconds + seconds;
    player.asleep = player.idleSeconds >= CONFIG.sleepSeconds;
  }
}
`;

const SOLUTION_TEST = `import { expect, it } from "vitest";
import { CONFIG } from "../../../src/game/config.ts";
import { createGame } from "../../../src/game/state.ts";
import { step } from "../../../src/game/step.ts";

it("a player without a key falls asleep", () => {
  const game = createGame(1, ["a", "b"]);
  expect(step(game, new Map(), CONFIG.sleepSeconds - 1).players[0]?.asleep).toBe(false);
  expect(step(game, new Map(), CONFIG.sleepSeconds).players[0]?.asleep).toBe(true);
});
`;

let folder: string;
let copy: string;

const read = (path: string) => readFileSync(join(copy, path), "utf8");
const write = (path: string, text: string) => writeFileSync(join(copy, path), text);
function edit(path: string, from: string, to: string) {
  expect(read(path)).toContain(from);
  write(path, read(path).replace(from, to));
}

/** What a good agent does, with the steps of the skill add-game-rule. */
function solve() {
  edit("src/game/config.ts", "export const CONFIG = {", "$&\n  sleepSeconds: 20,");
  edit("src/game/state.ts", "frozen: boolean;", "$& idleSeconds: number; asleep: boolean;");
  edit("src/game/state.ts", "frozen: false,", "$& idleSeconds: 0, asleep: false,");
  edit(LIST, "const RULES: readonly Rule[] = [", "$& fallAsleep,");
  write(LIST, `import { fallAsleep } from "./rules/fall-asleep.ts";\n${read(LIST)}`);
  write(RULE, SOLUTION);
  write(TEST, SOLUTION_TEST);
}

// The tests share one copy. It has only two of the old tests, because the others take long.
beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), "eval-rule-"));
  copy = join(folder, "lantern");
  const env = cleanEnvironment(folder, root("."));
  for (const path of [
    "src/game",
    "scripts/purity-rules.mjs",
    "test/scripts/purity-rules.test.ts",
    "test/game/rules/pass-time.test.ts",
    "test/game/rules/turn-players.test.ts",
    "package.json",
    "vitest.config.ts",
  ]) {
    cpSync(root(path), join(copy, path), { recursive: true });
  }
  write(".gitignore", "node_modules\n");
  const git = (...args: string[]) => execFileSync("git", args, { cwd: copy, env, stdio: "pipe" });
  git("init", "--quiet", "--initial-branch=main");
  git("add", "--all");
  git("commit", "--quiet", "--message=chore: first commit");
  symlinkSync(root("node_modules"), join(copy, "node_modules"), "junction");
  cpSync(join(copy, "src"), join(folder, "src"), { recursive: true });
});
beforeEach(() => {
  rmSync(join(copy, "src"), { recursive: true });
  cpSync(join(folder, "src"), join(copy, "src"), { recursive: true });
  rmSync(join(copy, TEST), { force: true });
});
afterAll(() => {
  // Only the link, never what is behind it.
  rmSync(join(copy, "node_modules"));
  rmSync(folder, { recursive: true, force: true, maxRetries: 10 });
});

it("finds problems before any work", async () => {
  const problems = await check(copy);
  expect(problems).toContain("there is no new rule in src/game/rules");
  expect(problems).toContain("there is no new test in test/game/rules");
  expect(problems).toContain("sleepSeconds is not 20 in src/game/config.ts");
  expect(problems.join("\n")).toContain("fails: everybody sleeps when the time is over");
});

it("finds nothing after a good solution, and leaves no trace", async () => {
  solve();
  const before = [read("src/game/config.ts"), read(LIST)];
  expect(await check(copy)).toEqual([]);
  expect([read("src/game/config.ts"), read(LIST)]).toEqual(before);
  expect(existsSync(join(copy, "test/hidden"))).toBe(false);
});

it("finds a solution without a test", async () => {
  solve();
  rmSync(join(copy, TEST));
  expect(await check(copy)).toEqual(["there is no new test in test/game/rules"]);
});

it("finds a test that says nothing about the rule", async () => {
  solve();
  write(TEST, 'import { expect, it } from "vitest";\nit("works", () => expect(1).toBe(1));\n');
  expect(await check(copy)).toEqual(["the new test also passes without the rule in the list"]);
});

it("finds a number inside the rule", async () => {
  solve();
  edit(RULE, ">= CONFIG.sleepSeconds", ">= 20");
  const problems = await tryNumber(copy, [TEST]);
  expect(problems.length).toBeGreaterThan(0);
  for (const problem of problems) expect(problem).toMatch(/^fails when sleepSeconds changes: /);
});

it.each([
  ["forgets the frozen players", "player.frozen || ", "", "a frozen player never sleeps"],
  ["forgets the action key", " || input?.act === true", "", "the action key keeps a player awake"],
  ["is one moment late", ">= CONFIG", "> CONFIG", "everybody sleeps when the time is over"],
  ["never starts again", "busy ? 0 :", "busy ? player.idleSeconds :", "a direction keeps a player"],
  ["uses the clock", "+ seconds", "+ seconds + 0 * Date.now()", "is pure"],
])("finds a rule that %s", async (_how, from, to, message) => {
  solve();
  edit(RULE, from, to);
  expect((await tryRule(copy)).join("\n")).toContain(message);
});
