// Runs the check issue-accepted again after a review, so the same red check can turn green.
//   GH_TOKEN=... node scripts/recheck-accepted.mjs <owner/repo> <commit>
import { execFileSync } from "node:child_process";
import { setTimeout } from "node:timers/promises";
import { neverStarted, newestPerEvent } from "./recheck-rules.mjs";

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
  const newest = newestPerEvent(JSON.parse(api(query)).workflow_runs);
  const found = newest.filter((run) => !neverStarted(run));
  if (found.length > 0 && found.every((run) => run.status === "completed")) {
    for (const run of found) {
      api("--method", "POST", `repos/${repo}/actions/runs/${run.id}/rerun`);
      console.log(`Started again: ${run.html_url} (${run.event})`);
    }
    for (const run of newest.filter(neverStarted)) {
      // GitHub shows a line that starts like this as a warning on the page of the run.
      console.log(
        `::warning::The gate from main never started (${run.html_url}). ` +
          "Allow pull_request_target for issue-accepted.yml: Settings, Actions, Policies.",
      );
    }
    process.exit(0);
  }
  await setTimeout(5000);
}
console.error("Found no finished run of issue-accepted for this commit.");
process.exit(1);
