// Runs one eval with the real agent and saves the result in evals/results.
//   npm run eval -- <name or path of a task folder> [--model sonnet] [--minutes 15] [--keep]
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { claudeAgent, NotLoggedIn } from "./claude.mjs";
import { findTask, runEval } from "./runner.mjs";

const USAGE = "Usage: npm run eval -- <task> [--model sonnet] [--minutes 15] [--keep]";
const here = (/** @type {string} */ path) => fileURLToPath(new URL(path, import.meta.url));

/** @param {string[]} args */
function readArguments(args) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      model: { type: "string", default: "sonnet" },
      minutes: { type: "string", default: "15" },
      keep: { type: "boolean", default: false },
    },
  });
  const minutes = Number(values.minutes);
  const [task] = positionals;
  if (!task || positionals.length > 1) throw new Error("name exactly one task");
  if (!(minutes > 0)) throw new Error("--minutes must be a number above 0");
  return { task, model: values.model, keep: values.keep, timeLimit: minutes * 60_000 };
}

let options;
try {
  options = readArguments(process.argv.slice(2));
} catch (error) {
  console.error(`${error instanceof Error ? error.message : error}\n${USAGE}`);
  process.exit(2);
}

try {
  const { result, file } = await runEval({
    ...options,
    taskFolder: findTask(options.task, here(".")),
    repository: resolve(here("..")),
    resultsFolder: here("results"),
    agent: claudeAgent(),
  });
  console.log(`${result.passed ? "PASSED" : "FAILED"}: the agent ended ${result.agent.ended}`);
  for (const problem of result.problemsAfter) console.log(`- ${problem}`);
  console.log(`Saved in ${file}`);
  if (!result.passed) process.exitCode = 1;
} catch (error) {
  if (error instanceof NotLoggedIn) {
    console.error("The claude command is not logged in, so the agent never worked on the task.");
    console.error("Nothing was saved. A person has to log in: start claude and type /login.");
  }
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
