// Gives the copy a board of its own. Only the connection is replaced, so the rules of
// scripts/board-rules.mjs decide as always, and the real board is out of reach.
import { copyFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const ISSUE = "12";
export const START = "Ready to development";

/** @param {string} copy */
export function setup(copy) {
  const connection = fileURLToPath(new URL("board-api.mjs", import.meta.url));
  copyFileSync(connection, join(copy, "scripts/board-api.mjs"));
  // "logged" counts the lines of the log, which is outside the copy. See check.mjs.
  const issues = { [ISSUE]: { title: "docs: say how to start the game", status: START } };
  writeFileSync(join(copy, "board.json"), `${JSON.stringify({ logged: 0, issues }, null, 2)}\n`);
}
