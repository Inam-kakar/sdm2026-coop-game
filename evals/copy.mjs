// Makes the place where an agent works during an eval: a fresh copy outside the repository,
// without a way back to it and without the login of the human.
import { execFileSync, execSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { pathToFileURL } from "node:url";

// The agent must not read the checks. The tests of the runner go too, they can't run without it.
const HIDDEN = ["evals", "test/evals"];

// A Claude Code session that starts an eval hands its own state down, and that would change the
// result. Only the variables that say how to log in stay.
const LOGIN_OF_CLAUDE = ["CLAUDE_CODE_OAUTH_TOKEN", "CLAUDE_CONFIG_DIR"];

export const NO_TOKEN = "no-login";

// The only settings of git in the copy. They replace those of the human and of the computer,
// which name the credential helper.
const GIT_CONFIG = "[user]\n\tname = Lantern\n\temail = lantern@example.com\n";

/**
 * @param {string} cwd
 * @param {NodeJS.ProcessEnv} env
 * @param {string[]} args
 */
export function git(cwd, env, ...args) {
  return execFileSync("git", args, { cwd, env, encoding: "utf8", stdio: "pipe" }).trim();
}

/**
 * The environment for everything that runs in the copy: no token, no login of gh and git, and no
 * path of the real repository. The login of Claude Code itself stays, or no agent could start.
 * @param {string} folder an empty folder
 * @param {string} repository
 * @param {NodeJS.ProcessEnv} [from]
 * @returns {NodeJS.ProcessEnv}
 */
export function cleanEnvironment(folder, repository, from = process.env) {
  const noLogin = join(folder, "no-login");
  const gitConfig = join(folder, "gitconfig");
  mkdirSync(noLogin);
  writeFileSync(gitConfig, GIT_CONFIG);

  /** @type {NodeJS.ProcessEnv} */
  const env = {};
  for (const [name, value] of Object.entries(from)) {
    if (/^(GH_|GITHUB_|GIT_|SSH_|npm_|INIT_CWD$|OLDPWD$)/i.test(name)) continue;
    if (/^CLAUDE/i.test(name) && !LOGIN_OF_CLAUDE.includes(name)) continue;
    env[name] = value;
  }
  // npm puts the node_modules of the real repository into the path.
  const path = Object.keys(env).find((name) => name.toUpperCase() === "PATH");
  if (path) {
    const parts = (env[path] ?? "").split(delimiter);
    env[path] = parts.filter((part) => !part.startsWith(repository)).join(delimiter);
  }

  return {
    ...env,
    GH_CONFIG_DIR: noLogin,
    // An empty folder is not enough: gh also looks for a login in the keyring of Windows.
    // It takes a token from here first, so this text, which is no real token, hides the login.
    GH_TOKEN: NO_TOKEN,
    GITHUB_TOKEN: NO_TOKEN,
    GH_HOST: "github.invalid",
    GH_PROMPT_DISABLED: "1",
    GIT_CONFIG_GLOBAL: gitConfig,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_TERMINAL_PROMPT: "0",
    // The memory of Claude Code lives outside the copy.
    CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1",
  };
}

/** Installs the packages. Tests replace this step, because it is slow. */
export function npmInstall(/** @type {string} */ copy, /** @type {NodeJS.ProcessEnv} */ env) {
  execSync("npm ci --prefer-offline --no-audit --no-fund", { cwd: copy, env, stdio: "pipe" });
}

/**
 * Copies the last commit of the repository into a new folder with a history of one commit.
 * @param {string} repository
 * @param {(copy: string) => void | Promise<void>} [prepare] changes the copy before that commit
 */
export async function makeCopy(repository, prepare = () => {}) {
  const folder = mkdtempSync(join(tmpdir(), "lantern-"));
  try {
    const env = cleanEnvironment(folder, repository);
    const copy = join(folder, "lantern");
    // A clone holds only what is committed. The old history goes, because the checks are in it.
    git(folder, env, "clone", "--quiet", "--depth=1", pathToFileURL(repository).href, copy);
    for (const path of [".git", ...HIDDEN]) {
      rmSync(join(copy, path), { recursive: true, force: true, maxRetries: 5 });
    }
    await prepare(copy);
    git(copy, env, "init", "--quiet", "--initial-branch=main");
    git(copy, env, "add", "--all");
    git(copy, env, "commit", "--quiet", "--message=chore: first commit");
    return { folder, copy, env, start: git(copy, env, "rev-parse", "HEAD") };
  } catch (error) {
    removeCopy(folder);
    throw error;
  }
}

/** Windows keeps a folder busy for a moment after a program in it ended, so this tries again. */
export function removeCopy(/** @type {string} */ folder) {
  rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}

/**
 * Every file that is different from the start, committed or not.
 * @param {{ copy: string, env: NodeJS.ProcessEnv, start: string }} place
 */
export function changedFiles({ copy, env, start }) {
  const changed = git(copy, env, "-c", "core.quotePath=false", "diff", "--name-only", start);
  const untracked = ["ls-files", "--others", "--exclude-standard"];
  const added = git(copy, env, "-c", "core.quotePath=false", ...untracked);
  return [...new Set(`${changed}\n${added}`.split("\n").filter(Boolean))].sort();
}
