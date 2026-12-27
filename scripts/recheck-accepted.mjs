// Runs the check issue-accepted again after a review, so the same red check can turn green.
//   GH_TOKEN=... node scripts/recheck-accepted.mjs <owner/repo> <commit>
import { execFileSync } from "node:child_process";
import { setTimeout } from "node:timers/promises";
import { newestPerEvent } from "./recheck-rules.mjs";

const [repo, commit] = process.argv.slice(2);
if (!repo || !commit) {
  console.error("Usage: node scripts/recheck-accepted.mjs <owner/repo> <commit>");
  process.exit(2);
}

/** @param {string[]} args */
const api = (...args) => execFileSync("gh", ["api", ...args], { encoding: "utf8" });

const runs = `repos/${repo}/actions/workflows/issue-accepted.yml/runs`;
const query = `${runs}?head_sha=${commit}&per_page=100`;

// GitHub refuses to repeat a run that is still going, so wait for it first.
for (let tries = 0; tries < 30; tries++) {
  const found = newestPerEvent(JSON.parse(api(query)).workflow_runs);
  if (found.length > 0 && found.every((run) => run.status === "completed")) {
    for (const run of found) {
      api("--method", "POST", `repos/${repo}/actions/runs/${run.id}/rerun`);
      console.log(`Started again: ${run.html_url} (${run.event})`);
    }
    process.exit(0);
  }
  await setTimeout(5000);
}
console.error("Found no finished run of issue-accepted for this commit.");
process.exit(1);
