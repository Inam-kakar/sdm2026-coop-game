// Talks to GitHub through the gh command, on this computer with your login and in CI with GH_TOKEN.
import { execFileSync } from "node:child_process";

/**
 * @param {string} path for example repos/owner/name
 * @returns {any} the answer. Every error throws.
 */
export function rest(path) {
  const answer = execFileSync("gh", ["api", path], { encoding: "utf8", timeout: 30_000 });
  return JSON.parse(answer);
}

/**
 * @param {string} query
 * @param {Record<string, unknown>} [variables]
 * @returns {any} the data of the answer. Every error throws, also a partial one.
 */
export function graphql(query, variables = {}) {
  let answer;
  try {
    answer = execFileSync("gh", ["api", "graphql", "--input", "-"], {
      input: JSON.stringify({ query, variables }),
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"],
      timeout: 30_000,
    });
  } catch (error) {
    const { stderr, message } = /** @type {{ stderr?: string, message: string }} */ (error);
    throw new Error(`GitHub did not answer the question: ${(stderr || message).trim()}`);
  }
  const { data, errors } = JSON.parse(answer);
  if (errors?.length || !data) throw new Error(`GitHub answered with an error: ${answer}`);
  return data;
}
