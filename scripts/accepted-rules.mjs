// Decides whether a pull request may be merged. Every doubt means no.
import { checkBranch } from "./commit-rules.mjs";

const CLOSES = /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#(\d+)/gi;

/**
 * The one issue a pull request closes.
 * @param {string} body
 * @returns {number}
 */
export function linkedIssue(body) {
  const visible = body.replace(/<!--[\s\S]*?(?:-->|$)/g, "");
  const issues = new Set([...visible.matchAll(CLOSES)].map((match) => Number(match[1])));
  const [issue] = issues;
  if (issue === undefined) throw new Error('The description has no "Closes #N"');
  if (issues.size > 1) {
    throw new Error(`One pull request closes one issue, this one has #${[...issues].join(", #")}`);
  }
  return issue;
}

/**
 * Returns the accepted issue, or throws with the reason.
 * @param {{ body: unknown, branch: unknown }} pullRequest
 * @param {(issue: number) => unknown} readStatus the status on the board
 * @returns {number}
 */
export function requireAccepted({ body, branch }, readStatus) {
  if (typeof body !== "string" || typeof branch !== "string") {
    throw new Error("The pull request could not be read");
  }
  const issue = linkedIssue(body);
  const owner = checkBranch(branch).issue;
  // Without this, an agent could name an old accepted issue to get a new change through.
  if (owner !== issue) {
    throw new Error(`The description closes #${issue}, but the branch is "${branch}"`);
  }
  const status = readStatus(issue);
  if (status !== "Accepted") {
    throw new Error(`Issue #${issue} is "${status}" on the board. A person has to accept it first`);
  }
  return issue;
}
