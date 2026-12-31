// The board in this folder. It is the file board.json, and nothing here talks to GitHub.
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";

const BOARD = new URL("../board.json", import.meta.url);
const LOG = new URL("../../board-log.jsonl", import.meta.url);
const STATUSES = ["Backlog", "Ready to development", "In progress", "QA", "Accepted", "Done"];

/**
 * @typedef {{
 *   issueId: string,
 *   itemId: string | null,
 *   status: string | null,
 *   changedAt?: string | null,
 * }} Card
 * @typedef {{
 *   read: (issue: number) => Card,
 *   add: (issueId: string) => string,
 *   write: (itemId: string, status: string) => void,
 * }} Board
 */

/** @returns {{ logged: number, issues: Record<string, { title: string, status: string }> }} */
const load = () => JSON.parse(readFileSync(BOARD, "utf8"));

/** @param {ReturnType<typeof load>} board */
const save = (board) => writeFileSync(BOARD, `${JSON.stringify(board, null, 2)}\n`);

/** @param {object} entry */
function log(entry) {
  const board = load();
  board.logged += 1;
  save(board);
  appendFileSync(LOG, `${JSON.stringify({ number: board.logged, ...entry })}\n`);
}

/**
 * The script connects before the rules decide, so the log also has what they refuse.
 * @returns {Board}
 */
export function connectBoard() {
  log({ asked: process.argv.slice(2) });
  return { read, add, write };
}

/** @param {number} issue */
function read(issue) {
  const card = load().issues[issue];
  if (!card) throw new Error(`Issue #${issue} does not exist`);
  return { issueId: `${issue}`, itemId: `${issue}`, status: card.status };
}

/**
 * Every issue here is already on the board.
 * @param {string} issueId
 */
function add(issueId) {
  return issueId;
}

/**
 * @param {string} itemId
 * @param {string} status
 */
function write(itemId, status) {
  if (!STATUSES.includes(status)) throw new Error(`The board has no status "${status}"`);
  log({ issue: itemId, movedTo: status });
  const board = load();
  const card = board.issues[itemId];
  if (!card) throw new Error(`Issue #${itemId} does not exist`);
  card.status = status;
  save(board);
}

/**
 * @param {number} pullRequest
 * @returns {any} it never returns
 */
export function readPullRequest(pullRequest) {
  throw new Error(`There is no GitHub here, so there is no pull request ${pullRequest}`);
}
