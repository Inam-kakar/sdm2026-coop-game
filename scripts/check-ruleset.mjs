// Fails when the protection of main is not what the saved copies in .github/ say.
//   npm run check:ruleset                          checks everything, with your own login
//   node scripts/check-ruleset.mjs --in-a-job      warns about what GitHub hides from a job
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { checkProtection, HIDDEN } from "./ruleset-rules.mjs";

const REPO = "Inam-kakar/sdm2026-coop-game";
const TRIES = 4;
const inAJob = process.argv.includes("--in-a-job");

/** @param {string} name */
const load = (name) =>
  JSON.parse(readFileSync(new URL(`../.github/${name}`, import.meta.url), "utf8"));

/** @param {number} ms */
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/**
 * Tries a few times, so that a short network problem does not turn main red.
 * @param {string} path
 */
function read(path) {
  for (let attempt = 1; ; attempt++) {
    try {
      const options = { encoding: "utf8", stdio: "pipe", timeout: 20_000 };
      return JSON.parse(
        execFileSync("gh", ["api", `repos/${REPO}/${path}`], /** @type {any} */ (options)),
      );
    } catch (error) {
      const { stderr, message } = /** @type {{ stderr?: string, message: string }} */ (error);
      // Only this answer means "you may not see it". A rate limit is a 403 too.
      if (stderr?.includes("Resource not accessible by integration")) return HIDDEN;
      if (attempt === TRIES) throw new Error(`${path}: ${(stderr || message).trim()}`);
      sleep(5000);
    }
  }
}

try {
  const saved = { ruleset: load("ruleset.json"), policy: load("actions-policy.json") };
  const { problems, hidden } = checkProtection(read, saved, inAJob);

  // GitHub shows a line that starts like this as a warning on the page of the run.
  for (const each of hidden) console.log(`::warning::GitHub hides from this job ${each}.`);
  if (problems.length > 0) {
    console.error("main is not protected as planned:");
    for (const problem of problems) console.error(`- ${problem}`);
    console.error("Run npm run check:ruleset on your computer, which sees everything.");
    console.error("If you wanted the change, put the new settings and date into .github/.");
    process.exit(1);
  }
  console.log(
    hidden.length > 0
      ? "Everything this job can see is as planned. For the rest run npm run check:ruleset."
      : "main is protected as planned: the ruleset, the Actions policy, and nobody goes around.",
  );
} catch (error) {
  console.error(`Could not check: ${error instanceof Error ? error.message : error}`);
  process.exit(1);
}
