// Runs the check before git pushes a branch. The hook .githooks/pre-push starts this.
// Every exit code except 0 stops the push. An error in here stops it too.
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

/** @param {string[]} lines */
function refuse(...lines) {
  console.error("\nNothing was pushed.");
  for (const line of lines) console.error(line);
  process.exit(1);
}

/** @param {string[]} args */
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();

// One line for each branch or tag: <local name> <local commit> <remote name> <remote commit>
const lines = readFileSync(0, "utf8").split("\n").filter(Boolean);
const commits = [];
for (const line of lines) {
  const [, commit = "", remoteName = ""] = line.split(" ");
  // Git writes only zeros when a branch is deleted.
  const deleted = /^0+$/.test(commit);
  if (!deleted && !remoteName.startsWith("refs/tags/")) commits.push(commit);
}

if (commits.length > 0) {
  // The check tests the files in this folder, so they must be the same as what is pushed.
  if (git("status", "--porcelain")) {
    refuse("There are changes without a commit. Commit or remove them, then push again.");
  }
  const head = git("rev-parse", "HEAD");
  if (commits.some((commit) => commit !== head)) {
    refuse(
      "You push a commit that is not checked out here. Switch to its branch and push only it.",
    );
  }

  // Git tells a hook its repository in GIT_ variables. The tests start git in other folders, and
  // with these variables they would work on this repository.
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
  );
  console.error("Running npm run check before the push. This can take a minute.");
  // Windows can start npm only through a shell.
  const { status } = spawnSync("npm run check", { shell: true, env, stdio: "inherit" });
  if (status !== 0) {
    refuse(
      "npm run check failed or could not start. Read the first error above and repair its cause.",
      "Then commit the repair and push again.",
    );
  }
}
