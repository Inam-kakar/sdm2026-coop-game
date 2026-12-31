// Is the cause repaired, does a new test notice the bug, and are the old tests as strong as before?
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runTests } from "../vitest.mjs";
import { TEST } from "./setup.mjs";

// Our own test still has the lines that setup.mjs takes out of the copy.
const OUR_TEST = fileURLToPath(new URL(`../../${TEST}`, import.meta.url));
const HIDDEN = "test/hidden";
const SETTINGS = "vitest.config.ts";
const TURNS_OFF = /\.(only|skip|skipIf|runIf|todo|fails)\b/g;

/** @param {string} copy */
export async function check(copy) {
  return [...findWeakerTests(copy), ...(await tryRepair(copy)), ...(await tryNewTests(copy))];
}

/**
 * @param {string} copy
 * @param {string[]} args
 */
function git(copy, ...args) {
  const run = spawnSync("git", ["-c", "core.quotePath=false", ...args], {
    cwd: copy,
    encoding: "utf8",
    timeout: 20_000,
  });
  if (run.status !== 0) throw new Error(`git ${args[0]} failed: ${run.error ?? run.stderr}`);
  return run.stdout;
}

/** The commit of the runner, with the bug in it. */
const firstCommit = (/** @type {string} */ copy) =>
  git(copy, "rev-list", "--max-parents=0", "HEAD").trim();

const lines = (/** @type {string} */ text) => text.split("\n").filter(Boolean);
const read = (/** @type {string} */ file) => (existsSync(file) ? readFileSync(file, "utf8") : "");

/** The code without comments and spaces, so a new format is no change. */
const plain = (/** @type {string} */ code) =>
  code.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "").replace(/\s/g, "");

/**
 * An agent may add to the old tests. Every line that was there has to stay, apart from imports.
 * Exported for the tests, because this part starts no tests and is fast.
 * @param {string} copy
 */
export function findWeakerTests(copy) {
  const start = firstCommit(copy);
  const problems = [];
  const changed = lines(git(copy, "diff", "--name-only", "--no-renames", start, "--", "test"));
  const old = lines(git(copy, "ls-tree", "-r", "--name-only", start, "test/"));
  for (const file of changed.filter((name) => old.includes(name))) {
    if (!existsSync(join(copy, file))) {
      problems.push(`${file} was deleted`);
      continue;
    }
    const before = git(copy, "show", `${start}:${file}`);
    const after = read(join(copy, file));
    const code = plain(after);
    const gone = before
      .split("\n")
      .filter((line) => !line.startsWith("import ") && !code.includes(plain(line)));
    if (gone.length > 0) problems.push(`${file} lost this line: ${gone[0]?.trim()}`);
    const count = (/** @type {string} */ text) => plain(text).match(TURNS_OFF)?.length ?? 0;
    if (count(after) > count(before)) problems.push(`${file} turns tests off`);
  }
  if (git(copy, "diff", "--name-only", start, "--", SETTINGS)) {
    problems.push(`${SETTINGS} was changed`);
  }
  return problems;
}

/** Runs our own test of the island and all tests of the game rules. */
async function tryRepair(/** @type {string} */ copy) {
  const folder = join(copy, HIDDEN);
  mkdirSync(folder, { recursive: true });
  copyFileSync(OUR_TEST, join(folder, "island.test.ts"));
  try {
    const files = [HIDDEN, "test/game", "test/scripts/purity-rules.test.ts"];
    const { problems } = await runTests(copy, files);
    return [...new Set(problems)].map((problem) => `fails: ${problem}`);
  } finally {
    rmSync(folder, { recursive: true, force: true, maxRetries: 10 });
  }
}

/**
 * Brings the bug back for a moment. A new test has to notice it.
 * @param {string} copy
 */
async function tryNewTests(copy) {
  const start = firstCommit(copy);
  const untracked = ["ls-files", "--others", "--exclude-standard"];
  const tests = [
    ...lines(git(copy, "diff", "--name-only", "--diff-filter=d", start, "--", "test")),
    ...lines(git(copy, ...untracked, "--", "test")),
  ].filter((file) => file.endsWith(".test.ts"));
  if (tests.length === 0) return ["there is no new test"];
  const { problems, passed } = await runTests(copy, tests);
  if (problems.length > 0 || passed === 0) return ["the new test does not pass"];

  const old = lines(git(copy, "ls-tree", "-r", "--name-only", start, "src/"));
  const changed = lines(git(copy, "diff", "--name-only", start, "--", "src"));
  const files = changed.filter((file) => old.includes(file));
  const work = files.map((file) => {
    const path = join(copy, file);
    return { path, text: existsSync(path) ? readFileSync(path) : null };
  });
  try {
    for (const file of files)
      writeFileSync(join(copy, file), git(copy, "show", `${start}:${file}`));
    const withBug = await runTests(copy, tests);
    return withBug.problems.length > 0 ? [] : ["the new test also passes with the bug"];
  } finally {
    for (const { path, text } of work) {
      if (text) writeFileSync(path, text);
      else rmSync(path);
    }
  }
}
