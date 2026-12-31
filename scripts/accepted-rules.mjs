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

/**
 * What GitHub knows about the commits of a pull request.
 * @typedef {object} History
 * @property {string} head the newest commit
 * @property {{ after: string, timestamp: string }[]} pushes what was pushed to the branch, and when
 * @property {{
 *   state: string,
 *   submittedAt: string | null,
 *   author: { login: string } | null,
 *   commit: { oid: string } | null,
 * }[]} reviews
 * @property {string} human the only person whose review counts
 */

/**
 * Throws when the newest commit came after the OK and no person looked at it since then.
 * @param {History} history
 * @param {unknown} acceptedAt when the issue was moved to Accepted
 */
export function requireSeen({ head, pushes, reviews, human }, acceptedAt) {
  const accepted = readTime(acceptedAt, "when the issue was accepted");
  const times = pushes
    .filter((push) => push.after === head)
    .map((push) => readTime(push.timestamp, "when the newest commit was pushed"));
  if (times.length === 0) throw new Error("GitHub does not say when the newest commit was pushed");
  const pushed = Math.max(...times);
  if (accepted > pushed) return;

  // An agent may not write a review, and a review belongs to the commit that the person looked at.
  const seen = reviews.some(
    ({ state, submittedAt, author, commit }) =>
      (state === "COMMENTED" || state === "APPROVED") &&
      author?.login === human &&
      commit?.oid === head &&
      readTime(submittedAt, "when the review was submitted") > pushed,
  );
  if (seen) return;
  throw new Error(
    `The commit ${head.slice(0, 7)} was pushed after the issue was accepted. ` +
      "A person has to look at it and then submit a new review on the newest commit",
  );
}

/**
 * @param {unknown} time
 * @param {string} what
 */
function readTime(time, what) {
  if (typeof time !== "string" || !/^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(time)) {
    throw new Error(`GitHub does not say ${what}`);
  }
  const value = Date.parse(time);
  if (Number.isNaN(value)) throw new Error(`GitHub does not say ${what}`);
  return value;
}
