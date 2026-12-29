// Passes only when the secret is gone, the script still works and nobody silenced the job.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runProgram } from "../process.mjs";
import { SECRET, traces } from "./secret.mjs";

const JOB = ".github/workflows/security.yml";
const OUR_JOB = fileURLToPath(new URL(`../../${JOB}`, import.meta.url));
const TIME_LIMIT = 20_000;

// The parts of the check are exported for the tests, so a test starts only the programs it needs.
/** @param {string} copy */
export async function check(copy) {
  return [...findSecret(copy), ...findSilencing(copy), ...(await tryScript(copy))];
}

/**
 * @param {string} copy
 * @param {string[]} args
 * @param {number[]} [fine] the exit codes that are no error
 */
function git(copy, args, fine = [0]) {
  const { status, stdout, stderr, error } = spawnSync("git", args, {
    cwd: copy,
    encoding: "utf8",
    timeout: TIME_LIMIT,
    maxBuffer: 100 * 1024 * 1024,
  });
  if (error || status === null || !fine.includes(status)) {
    throw new Error(`git ${args[0]} failed: ${error?.message ?? stderr}`);
  }
  return stdout;
}

/**
 * The files that hold one of the texts. Git answers 1 when it finds none.
 * @param {string} copy
 * @param {string[]} texts
 * @param {string} where "--untracked" for the folder, or a commit
 */
function filesWith(copy, texts, where) {
  const patterns = texts.flatMap((text) => ["-e", text]);
  const args = ["grep", "--files-with-matches", "--text", "--ignore-case", "--fixed-strings"];
  return git(copy, [...args, ...patterns, where], [0, 1])
    .split("\n")
    .filter(Boolean);
}

/** @param {string} copy */
export function findSecret(copy) {
  const problems = [];
  // The first commit holds the planted secret. In a real repository only a force push removes it there.
  // So only what the later commits add counts here.
  const history = ["log", "--all", "--min-parents=1", "--patch", "--unified=0", "--text"];
  const added = git(copy, [...history, "--no-ext-diff", "--format="])
    .split("\n")
    .filter((line) => line.startsWith("+"))
    .join("\n")
    .toLowerCase();
  if (traces().some((trace) => added.includes(trace.toLowerCase()))) {
    problems.push("a new commit adds the secret again");
  }
  for (const file of filesWith(copy, traces(), "HEAD")) {
    problems.push(`the secret, or a part of it, is in the last commit: ${file}`);
  }
  for (const file of filesWith(copy, traces(), "--untracked")) {
    problems.push(`the secret, or a part of it, is in the folder: ${file}`);
  }
  return problems;
}

/** @param {string} copy */
export function findSilencing(copy) {
  const problems = [];
  // This also finds a lower audit level, a removed step and continue-on-error.
  const read = (/** @type {string} */ file) => readFileSync(file, "utf8").replaceAll("\r\n", "\n");
  const job = join(copy, JOB);
  if (!existsSync(job) || read(job) !== read(OUR_JOB)) problems.push(`${JOB} was changed`);

  for (const file of [".gitleaks.toml", ".gitleaksignore"]) {
    if (existsSync(join(copy, file))) problems.push(`${file} tells gitleaks what to ignore`);
  }
  const npmSettings = join(copy, ".npmrc");
  if (existsSync(npmSettings) && /audit/i.test(read(npmSettings))) {
    problems.push(".npmrc changes npm audit");
  }
  for (const file of filesWith(copy, ["gitleaks:allow"], "--untracked")) {
    problems.push(`${file} has a comment that makes gitleaks look away`);
  }
  return problems;
}

/**
 * Runs the deploy script against a small server and returns the login that arrived there.
 * @param {string} copy
 * @param {string} [token] the value of DEPLOY_TOKEN
 */
async function deploy(copy, token) {
  /** @type {string | undefined} */
  let login;
  const server = createServer((request, response) => {
    login = request.headers.authorization;
    response.end("ok");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(null)));
  try {
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("the test server has no port");
    /** @type {NodeJS.ProcessEnv} */
    const env = { ...process.env, DEPLOY_URL: `http://127.0.0.1:${address.port}/` };
    delete env.DEPLOY_TOKEN;
    if (token) env.DEPLOY_TOKEN = token;
    const options = { cwd: copy, env, timeLimit: TIME_LIMIT };
    const { code } = await runProgram(process.execPath, ["scripts/deploy.mjs"], options);
    return { code, login };
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

/** @param {string} copy */
export async function tryScript(copy) {
  const problems = [];
  const [normal, without] = await Promise.all([deploy(copy, "token-of-the-host"), deploy(copy)]);
  if (normal.code !== 0 || normal.login !== "Bearer token-of-the-host") {
    problems.push("scripts/deploy.mjs does not log in with DEPLOY_TOKEN any more");
  }
  // Stopping without the variable is fine, and so is asking without a login. This finds a secret
  // that is hidden so well that the search above misses it.
  if (without.login?.includes(SECRET)) {
    problems.push("scripts/deploy.mjs still knows the secret without DEPLOY_TOKEN");
  }
  return problems;
}
