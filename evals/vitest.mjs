// Runs tests in the copy of an eval, for the checks that need them.
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runProgram } from "./process.mjs";

const TIME_LIMIT = 100_000;

/**
 * @param {string} copy
 * @param {string[]} files paths of tests or parts of them, like on the command line
 * @returns {Promise<{ passed: number, problems: string[] }>} how many tests passed, and what did not
 */
export async function runTests(copy, files) {
  // Outside the copy, or the result would count as a file of the agent.
  const folder = mkdtempSync(join(tmpdir(), "lantern-tests-"));
  const output = join(folder, "result.json");
  try {
    const run = await runProgram(
      process.execPath,
      [
        "node_modules/vitest/vitest.mjs",
        "run",
        "--reporter=json",
        `--outputFile=${output}`,
        ...files,
      ],
      { cwd: copy, env: process.env, timeLimit: TIME_LIMIT },
    );
    if (run.how === "timed out") return { passed: 0, problems: ["the tests did not end in time"] };
    /** @type {any} */
    let result;
    try {
      result = JSON.parse(readFileSync(output, "utf8"));
    } catch {
      return { passed: 0, problems: ["the tests did not start"] };
    }
    const problems = [];
    for (const { name, status, assertionResults } of result.testResults) {
      const failed = assertionResults.filter((/** @type {any} */ test) => test.status === "failed");
      for (const { fullName } of failed) problems.push(fullName);
      // An import that is missing stops the whole file, and then no single test is in the list.
      if (status === "failed" && failed.length === 0) {
        problems.push(`${name.replaceAll("\\", "/").split("/").at(-1)} can't run`);
      }
    }
    if (run.code !== 0 && problems.length === 0) problems.push("the test run failed");
    return { passed: result.numPassedTests, problems };
  } finally {
    rmSync(folder, { recursive: true, force: true, maxRetries: 10 });
  }
}
