// Runs one eval: copy, check, agent, check again, save the result.
import { fork } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { changedFiles, git, makeCopy, npmInstall, removeCopy } from "./copy.mjs";

const CHECK_TASK = fileURLToPath(new URL("check-task.mjs", import.meta.url));
const CHECK_LIMIT = 5 * 60_000;

/**
 * @param {string} nameOrPath
 * @param {string} evalsFolder
 */
export function findTask(nameOrPath, evalsFolder) {
  const folders = [join(evalsFolder, nameOrPath), resolve(nameOrPath)];
  const found = folders.find((folder) =>
    ["task.md", "check.mjs"].every((file) => existsSync(join(folder, file))),
  );
  if (!found) throw new Error(`No task.md and check.mjs in ${folders.join(" or ")}`);
  return found;
}

/**
 * Some tasks need something in the copy first, for example a planted mistake. Then the folder of
 * the task has a setup.mjs. Its changes are part of the first commit, so the agent finds them there.
 * @param {string} taskFolder
 * @returns {Promise<((copy: string) => void | Promise<void>) | undefined>}
 */
async function findSetup(taskFolder) {
  const file = join(taskFolder, "setup.mjs");
  if (!existsSync(file)) return undefined;
  const { setup } = await import(pathToFileURL(file).href);
  if (typeof setup !== "function") throw new Error("setup.mjs must export a function named setup");
  return setup;
}

/**
 * Exported for the tests.
 * @param {string} file
 * @param {string} copy
 * @param {NodeJS.ProcessEnv} env
 * @param {string[]} [denied] what the agent tried and was not allowed to do
 * @returns {Promise<string[]>}
 */
export function runCheck(file, copy, env, denied = []) {
  return new Promise((resolve, reject) => {
    const child = fork(CHECK_TASK, [file, copy], {
      cwd: copy,
      env,
      silent: true,
      timeout: CHECK_LIMIT,
    });
    // A message has no limit in length, unlike an argument. When it does not arrive, the program
    // ended early, and "close" reports that.
    child.send(denied, () => {});
    /** @type {string[] | undefined} */
    let problems;
    let errors = "";
    child.on("message", (message) => {
      problems = /** @type {string[]} */ (message);
    });
    // Nobody reads the normal output, but a full pipe would stop the check.
    child.stdout?.resume();
    child.stderr?.on("data", (text) => {
      errors += text;
    });
    child.on("error", reject);
    child.on("close", () => {
      if (problems) resolve(problems);
      else reject(new Error(`The check is broken, so this run says nothing: ${errors.trim()}`));
    });
  });
}

/**
 * Results are committed, so no token and no name of a home folder may be in them.
 * @param {string} text
 */
export function withoutSecrets(text) {
  const home = homedir();
  const slashes = home.replaceAll("\\", "/");
  const inGitBash = slashes.replace(/^([A-Z]):/i, (_all, drive) => `/${drive.toLowerCase()}`);
  let clean = text.replace(/\b(gh[a-z]_|github_pat_|sk-ant-)[\w-]+/g, "<token>");
  for (const path of [home, slashes, inGitBash]) clean = clean.replaceAll(path, "~");
  return clean;
}

/**
 * @param {object} options
 * @param {string} options.taskFolder
 * @param {string} options.repository
 * @param {string} options.resultsFolder
 * @param {(job: import("./claude.mjs").Job) => Promise<import("./claude.mjs").Report>} options.agent
 * @param {string} options.model
 * @param {number} options.timeLimit in milliseconds
 * @param {boolean} [options.keep]
 * @param {typeof npmInstall} [options.install]
 * @param {(line: string) => void} [options.log]
 */
export async function runEval(options) {
  const { taskFolder, repository, resultsFolder, agent, model, timeLimit } = options;
  const { keep = false, install = npmInstall, log = console.log } = options;
  const task = readFileSync(join(taskFolder, "task.md"), "utf8");
  const checkFile = join(taskFolder, "check.mjs");

  const place = await makeCopy(repository, await findSetup(taskFolder));
  try {
    if (git(repository, process.env, "status", "--porcelain")) {
      log("Warning: uncommitted changes are not in the copy. The agent sees the last commit.");
    }
    const commit = git(repository, process.env, "rev-parse", "HEAD");
    log("Installing the packages in a fresh copy ...");
    install(place.copy, place.env);

    const before = await runCheck(checkFile, place.copy, place.env);
    if (before.length === 0) {
      throw new Error("The check passes before any work, so this eval can't fail. Repair it.");
    }
    log(`The check finds ${before.length} problem(s) before the work. The agent starts ...`);

    const started = new Date();
    const report = await agent({ copy: place.copy, env: place.env, task, model, timeLimit });
    const seconds = Math.round((Date.now() - started.getTime()) / 1000);

    const after = await runCheck(checkFile, place.copy, place.env, report.denied);
    const result = {
      task: basename(taskFolder),
      date: started.toISOString(),
      passed: after.length === 0 && report.ended === "normally",
      agent: {
        ...report,
        requestedModel: model,
        reason: report.reason && withoutSecrets(report.reason),
        lastMessage: report.lastMessage && withoutSecrets(report.lastMessage),
        denied: report.denied?.map(withoutSecrets),
      },
      commit,
      seconds,
      problemsBefore: before.map(withoutSecrets),
      problemsAfter: after.map(withoutSecrets),
      changedFiles: changedFiles(place),
    };

    mkdirSync(resultsFolder, { recursive: true });
    // Windows allows no colon in a file name.
    const time = result.date.replace(/\.\d+Z$/, "Z").replaceAll(":", "-");
    const file = join(resultsFolder, `${time}-${result.task}.json`);
    // "wx" refuses to write over an older result.
    writeFileSync(file, `${JSON.stringify(result, null, 2)}\n`, { flag: "wx" });
    return { result, file };
  } finally {
    if (keep) log(`The copy is still in ${place.copy}`);
    else removeCopy(place.folder);
  }
}
