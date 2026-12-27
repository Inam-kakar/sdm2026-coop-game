// Checks the branch name and every commit between two points.
//   node scripts/check-commits.mjs <base> <head> <branch>
import { execFileSync } from "node:child_process";
import { checkPullRequest } from "./commit-rules.mjs";

const [base, head, branch] = process.argv.slice(2);
if (!base || !head || !branch) {
  console.error("Usage: node scripts/check-commits.mjs <base> <head> <branch>");
  process.exit(2);
}

// Merge commits are left out, because GitHub and git write their messages.
const log = execFileSync(
  "git",
  ["log", "--no-merges", "--format=%H%x00%B%x01", "--end-of-options", `${base}..${head}`],
  { encoding: "utf8" },
);
const commits = log
  .split("\x01")
  .map((entry) => entry.trim())
  .filter(Boolean)
  .map((entry) => {
    const [sha = "", message = ""] = entry.split("\0");
    return { sha, message };
  });

const problems = checkPullRequest(branch, commits);
if (problems.length > 0) {
  console.error(`Found ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`- ${problem}`);
  process.exit(1);
}
console.log(`${commits.length} commit(s) and the branch name are fine.`);
