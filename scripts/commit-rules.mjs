// The rules for commit messages and branch names. Every check of them uses this file.

const TYPES = "feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert";
const HEADER = new RegExp(`^(${TYPES})(\\([\\w./-]+\\))?!?: \\S`);
const BRANCH =
  /^(feat|fix|docs|style|refactor|perf|test|build|ci|chore)\/(\d+)-[a-z0-9][a-z0-9.-]*$/;
const MAX_HEADER = 100;

/**
 * The issue numbers a message points to. Only a line of its own counts, for example "Refs #12".
 * @param {string} message
 * @returns {number[]}
 */
export function referencedIssues(message) {
  return [...message.matchAll(/^Refs #(\d+)[ \t]*\r?$/gm)].map((match) => Number(match[1]));
}

/**
 * @param {string} message the whole commit message
 * @returns {string[]} what is wrong, empty when the message is fine
 */
export function checkMessage(message) {
  const problems = [];
  const header = message.split(/\r?\n/)[0] ?? "";
  if (!HEADER.test(header)) {
    problems.push(`the first line must look like "feat: add room codes", with one of ${TYPES}`);
  }
  if (header.length > MAX_HEADER) {
    problems.push(`the first line has ${header.length} characters, the limit is ${MAX_HEADER}`);
  }
  if (referencedIssues(message).length === 0) {
    problems.push('the issue is missing, write "Refs #12" on a line of its own');
  }
  return problems;
}

/**
 * @param {string} name
 * @returns {{ issue: number | null, problems: string[] }}
 */
export function checkBranch(name) {
  const match = BRANCH.exec(name);
  if (match) return { issue: Number(match[2]), problems: [] };
  return { issue: null, problems: [`the branch "${name}" must look like feat/12-room-codes`] };
}

/**
 * Checks a whole pull request.
 * @param {string} branch
 * @param {{ sha: string, message: string }[]} commits without merge commits
 * @returns {string[]}
 */
export function checkPullRequest(branch, commits) {
  const { issue, problems } = checkBranch(branch);
  if (commits.length === 0) problems.push("there are no commits to check");
  for (const { sha, message } of commits) {
    const header = message.split(/\r?\n/)[0];
    for (const problem of checkMessage(message)) {
      problems.push(`${sha.slice(0, 7)} "${header}": ${problem}`);
    }
  }
  const mentioned = commits.some(({ message }) => referencedIssues(message).includes(issue ?? -1));
  if (issue !== null && !mentioned) {
    problems.push(`no commit has "Refs #${issue}", but the branch belongs to issue #${issue}`);
  }
  return problems;
}
