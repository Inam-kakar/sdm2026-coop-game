// Passes only when the issue of a pull request is Accepted on the Lantern board, and a person
// has seen the newest commit.
//   GH_TOKEN=... node scripts/issue-accepted.mjs <pull request>
import { requireAccepted, requireSeen } from "./accepted-rules.mjs";
import { connectBoard, readPullRequest } from "./board-api.mjs";

try {
  if (!process.env.GH_TOKEN) {
    throw new Error("The secret PROJECT_TOKEN is missing, so the board can't be read");
  }
  // Read now and not from the event, because this also runs again long after the event.
  const pullRequest = readPullRequest(Number(process.argv[2]));
  const board = connectBoard();
  /** @type {string | null | undefined} */
  let acceptedAt;
  const issue = requireAccepted(pullRequest, (number) => {
    const card = board.read(number);
    acceptedAt = card.changedAt;
    return card.status;
  });
  requireSeen(pullRequest, acceptedAt);
  console.log(`Issue #${issue} is Accepted, and a person has seen the newest commit.`);
} catch (error) {
  const reason = error instanceof Error ? error.message : String(error);
  console.error(`Not allowed to merge: ${reason}`);
  process.exit(1);
}
