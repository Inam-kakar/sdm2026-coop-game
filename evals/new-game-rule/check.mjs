// Does the rule work, and are the rule, its number and its test in the right places?
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runTests } from "../vitest.mjs";

const HIDDEN_TESTS = fileURLToPath(new URL("hidden-tests.mjs", import.meta.url));
const HIDDEN = "test/hidden";
const RULES = "src/game/rules";
const TESTS = "test/game/rules";
const LIST = "src/game/step.ts";
const CONFIG = "src/game/config.ts";
/** The number from task.md, as it has to be in the config. */
const NUMBER = /(\bsleepSeconds: *)20\b/;

/** @param {string} copy */
export async function check(copy) {
  const start = firstCommit(copy);
  const rules = newFiles(copy, start, RULES);
  const tests = newFiles(copy, start, TESTS).filter((file) => file.endsWith(".test.ts"));
  const problems = [];
  if (rules.length === 0) problems.push(`there is no new rule in ${RULES}`);
  if (tests.length === 0) problems.push(`there is no new test in ${TESTS}`);
  const names = tests.map((file) => basename(file, ".test.ts"));
  if (tests.length > 0 && !rules.some((file) => names.includes(basename(file, ".ts")))) {
    problems.push("the test does not have the name of the rule");
  }

  problems.push(...(await tryRule(copy)), ...(await tryNumber(copy, tests)));
  if (tests.length > 0) problems.push(...(await tryWithoutRule(copy, start, tests)));
  return problems;
}

/**
 * @param {string} copy
 * @param {string[]} args
 */
function git(copy, ...args) {
  const run = spawnSync("git", args, { cwd: copy, encoding: "utf8", timeout: 20_000 });
  if (run.status !== 0) throw new Error(`git ${args[0]} failed: ${run.error ?? run.stderr}`);
  return run.stdout;
}

/** The commit of the runner, from before the work. */
const firstCommit = (/** @type {string} */ copy) =>
  git(copy, "rev-list", "--max-parents=0", "HEAD").trim();

/**
 * @param {string} copy
 * @param {string} start
 * @param {string} folder
 */
function newFiles(copy, start, folder) {
  const old = git(copy, "ls-tree", "--name-only", start, `${folder}/`).split("\n");
  if (!existsSync(join(copy, folder))) return [];
  return readdirSync(join(copy, folder))
    .map((name) => `${folder}/${name}`)
    .filter((file) => !old.includes(file));
}

/**
 * Puts the hidden tests into the copy, runs them with other tests and takes them out again.
 * @param {string} copy
 * @param {string[]} files
 */
async function runWithHidden(copy, files) {
  const folder = join(copy, HIDDEN);
  mkdirSync(folder, { recursive: true });
  copyFileSync(HIDDEN_TESTS, join(folder, "rule.test.ts"));
  try {
    return await runTests(copy, [HIDDEN, ...files]);
  } finally {
    rmSync(folder, { recursive: true, force: true, maxRetries: 10 });
  }
}

// These two parts of the check are exported for the tests, so a test starts only what it needs.
/** The hidden tests, and the tests that say that the other rules still work and are pure. */
export async function tryRule(/** @type {string} */ copy) {
  const files = ["test/game", "test/scripts/purity-rules.test.ts"];
  const { problems } = await runWithHidden(copy, files);
  return problems.map((problem) => `fails: ${problem}`);
}

/**
 * With another number in the config, the rule has to follow it and the tests must still pass.
 * @param {string} copy
 * @param {string[]} tests
 */
export async function tryNumber(copy, tests) {
  const file = join(copy, CONFIG);
  const text = existsSync(file) ? readFileSync(file, "utf8") : "";
  if (!NUMBER.test(text)) return [`sleepSeconds is not 20 in ${CONFIG}`];
  const changed = text.replace(NUMBER, "$113");
  return withFile(file, changed, async () => {
    const { problems } = await runWithHidden(copy, tests);
    return problems.map((problem) => `fails when sleepSeconds changes: ${problem}`);
  });
}

/**
 * Takes the rule out of the list. A test that still passes proves nothing.
 * @param {string} copy
 * @param {string} start
 * @param {string[]} tests
 */
async function tryWithoutRule(copy, start, tests) {
  const { passed } = await runTests(copy, tests);
  if (passed === 0) return ["the new test has no test that passes"];
  return withFile(join(copy, LIST), git(copy, "show", `${start}:${LIST}`), async () => {
    const { problems } = await runTests(copy, tests);
    return problems.length > 0 ? [] : ["the new test also passes without the rule in the list"];
  });
}

/**
 * Puts another text into a file for a moment. The work of the agent stays as it was.
 * @template T
 * @param {string} file
 * @param {string} text
 * @param {() => Promise<T>} work
 */
async function withFile(file, text, work) {
  const before = existsSync(file) ? readFileSync(file) : null;
  writeFileSync(file, text);
  try {
    return await work();
  } finally {
    if (before) writeFileSync(file, before);
    else rmSync(file);
  }
}
