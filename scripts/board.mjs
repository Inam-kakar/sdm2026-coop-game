// Moves an issue on the Lantern board, at most to QA.
//   npm run board -- 12 "In progress"
import { setTimeout } from "node:timers/promises";
import { connectBoard } from "./board-api.mjs";
import { AGENT_STATUSES, moveIssue } from "./board-rules.mjs";

const [issue, ...words] = process.argv.slice(2);
if (!issue || words.length === 0) {
  console.error(`Usage: npm run board -- <issue> <${AGENT_STATUSES.join(" | ")}>`);
  process.exit(2);
}

try {
  const settle = () => setTimeout(3000);
  const { from, to } = await moveIssue(Number(issue), words.join(" "), connectBoard(), settle);
  console.log(`Issue #${issue}: ${from ?? "not on the board"} -> ${to}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
