// What an agent may do on the board. Only a person sets Accepted, and Done comes after the merge.

/** Everything that is not in this list is refused. */
export const AGENT_STATUSES = ["Ready to development", "In progress", "QA"];
const HUMAN_STATUSES = ["Accepted", "Done"];

/** @param {string} text */
const simplify = (text) => text.toLowerCase().replace(/[^a-z]/g, "");

/**
 * Turns what was typed into the name on the board, or throws.
 * @param {string} typed
 */
export function chooseStatus(typed) {
  const wanted = simplify(typed);
  const status = AGENT_STATUSES.find((each) => simplify(each) === wanted);
  if (status) return status;
  if (HUMAN_STATUSES.some((each) => wanted.includes(simplify(each)))) {
    throw new Error(`Only a person moves an issue to ${HUMAN_STATUSES.join(" or ")}. Stop at QA.`);
  }
  throw new Error(`Unknown status "${typed}". Allowed: ${AGENT_STATUSES.join(", ")}`);
}

/**
 * Moves an issue and reads the board again to be sure.
 * @param {number} issue
 * @param {string} typed
 * @param {import("./board-api.mjs").Board} board
 * @param {() => Promise<void>} [settle] time for the automations of the board to act
 * @returns {Promise<{ from: string | null, to: string }>}
 */
export async function moveIssue(issue, typed, board, settle = async () => {}) {
  const status = chooseStatus(typed);
  if (!Number.isInteger(issue) || issue < 1) throw new Error("The issue must be a number like 12");

  const before = board.read(issue);
  if (before.status === "Done") throw new Error(`Issue #${issue} is Done. Open a new issue.`);
  // Starting is the only move that claims an issue, so it must not work twice.
  if (status === "In progress" && before.status === status) {
    throw new Error(
      `Issue #${issue} is already In progress, maybe another agent works on it. Stop and ask the human.`,
    );
  }
  board.write(before.itemId ?? board.add(before.issueId), status);

  await settle();
  const after = board.read(issue).status;
  if (after !== status) {
    throw new Error(`Issue #${issue} should be in ${status}, but the board says ${after}`);
  }
  return { from: before.status, to: status };
}
