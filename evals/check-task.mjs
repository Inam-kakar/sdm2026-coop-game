// Runs the check of one task and sends the problems to the runner. The runner starts this as a
// program of its own: a check runs code that the agent wrote, so it must not get the login of the
// human, and the second check must not see modules that the first one already loaded.
//   node evals/check-task.mjs <check.mjs> <copy>
import { pathToFileURL } from "node:url";

const [file = "", copy = ""] = process.argv.slice(2);
const { check } = await import(pathToFileURL(file).href);
if (typeof check !== "function") throw new Error("check.mjs must export a function named check");

const problems = await check(copy);
if (!Array.isArray(problems) || problems.some((problem) => typeof problem !== "string")) {
  throw new Error("the check must return a list of texts");
}
process.send?.(problems, () => process.exit(0));
