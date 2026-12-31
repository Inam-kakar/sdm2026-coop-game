// Reads and changes the Lantern board on GitHub.
import { graphql, rest } from "./github.mjs";

const OWNER = "Inam-kakar";
const REPO = "sdm2026-coop-game";
const BOARD = 3;

/**
 * @typedef {{
 *   issueId: string,
 *   itemId: string | null,
 *   status: string | null,
 *   changedAt?: string | null,
 * }} Card changedAt is when the status was set
 * @typedef {{
 *   read: (issue: number) => Card,
 *   add: (issueId: string) => string,
 *   write: (itemId: string, status: string) => void,
 * }} Board
 */

/** @returns {Board} */
export function connectBoard() {
  return { read, add, write };
}

/** @param {number} issue */
function read(issue) {
  const { repository } = graphql(
    `query($owner: String!, $repo: String!, $issue: Int!) {
      repository(owner: $owner, name: $repo) {
        issue(number: $issue) {
          id
          projectItems(first: 20) {
            nodes {
              id
              project { number owner { ... on User { login } } }
              fieldValueByName(name: "Status") {
                ... on ProjectV2ItemFieldSingleSelectValue { name updatedAt }
              }
            }
          }
        }
      }
    }`,
    { owner: OWNER, repo: REPO, issue },
  );
  if (!repository?.issue) throw new Error(`Issue #${issue} does not exist`);
  /** @type {any[]} */
  const items = repository.issue.projectItems.nodes;
  const item = items.find(
    (each) => each?.project?.number === BOARD && each.project.owner?.login === OWNER,
  );
  return {
    issueId: repository.issue.id,
    itemId: item?.id ?? null,
    status: item?.fieldValueByName?.name ?? null,
    changedAt: item?.fieldValueByName?.updatedAt ?? null,
  };
}

/**
 * @param {number} pullRequest
 * @returns {{ body: string, branch: string } & import("./accepted-rules.mjs").History}
 */
export function readPullRequest(pullRequest) {
  const { repository } = graphql(
    `query($owner: String!, $repo: String!, $number: Int!) {
      repository(owner: $owner, name: $repo) {
        pullRequest(number: $number) {
          body
          headRefName
          headRefOid
          reviews(last: 100) { nodes { state submittedAt author { login } commit { oid } } }
        }
      }
    }`,
    { owner: OWNER, repo: REPO, number: pullRequest },
  );
  const { body, headRefName: branch, headRefOid: head, reviews } = repository.pullRequest;
  // The date inside a commit comes from the computer of its author. This list comes from GitHub.
  const ref = encodeURIComponent(`refs/heads/${branch}`);
  const pushes = rest(`repos/${OWNER}/${REPO}/activity?ref=${ref}&per_page=100`);
  return { body, branch, head, pushes, reviews: reviews.nodes, human: OWNER };
}

function describeBoard() {
  const { user } = graphql(
    `query($owner: String!, $board: Int!) {
      user(login: $owner) {
        projectV2(number: $board) {
          id
          field(name: "Status") {
            ... on ProjectV2SingleSelectField { id options { id name } }
          }
        }
      }
    }`,
    { owner: OWNER, board: BOARD },
  );
  if (!user?.projectV2?.field) throw new Error("The Lantern board has no Status field");
  return user.projectV2;
}

/** @param {string} issueId */
function add(issueId) {
  return graphql(
    `mutation($board: ID!, $issue: ID!) {
      addProjectV2ItemById(input: { projectId: $board, contentId: $issue }) { item { id } }
    }`,
    { board: describeBoard().id, issue: issueId },
  ).addProjectV2ItemById.item.id;
}

/**
 * @param {string} itemId
 * @param {string} status
 */
function write(itemId, status) {
  const board = describeBoard();
  /** @type {{ id: string, name: string }[]} */
  const options = board.field.options;
  const option = options.find((each) => each.name === status);
  if (!option) throw new Error(`The board has no status "${status}"`);
  graphql(
    `mutation($board: ID!, $item: ID!, $field: ID!, $option: String!) {
      updateProjectV2ItemFieldValue(input: {
        projectId: $board, itemId: $item, fieldId: $field,
        value: { singleSelectOptionId: $option }
      }) { projectV2Item { id } }
    }`,
    { board: board.id, item: itemId, field: board.field.id, option: option.id },
  );
}
