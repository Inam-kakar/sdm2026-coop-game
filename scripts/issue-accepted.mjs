// Passes only when the issue of a pull request is Accepted on the Lantern board.
//   GH_TOKEN=... node scripts/issue-accepted.mjs <pull request>
import { requireAccepted } from "./accepted-rules.mjs";
import { connectBoard, readPullRequest } from "./board-api.mjs";

try {
  if (!process.env.GH_TOKEN) {
    throw new Error("The secret PROJECT_TOKEN is missing, so the board can't be read");
  }
  // Read now and not from the event, because this also runs again long after the event.
  const pullRequest = readPullRequest(Number(process.argv[2]));
  const board = connectBoard();
  const issue = requireAccepted(pullRequest, (number) => board.read(number).status);
  console.log(`Issue #${issue} is Accepted.`);
} catch (error) {
  const reason = error instanceof Error ? error.message : String(error);
  console.error(`Not allowed to merge: ${reason}`);
  process.exit(1);
}
