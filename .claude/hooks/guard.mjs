// Claude Code runs this before every tool that .claude/settings.json names.
// Exit code 0 lets the action through, exit code 2 blocks it and shows the reason to the agent.
// Everything that goes wrong in here also ends with 2, because a broken guard has to block.
import { readFileSync } from "node:fs";

/** @param {string} reason */
function block(reason) {
  process.stderr.write(`Blocked by .claude/hooks/guard.mjs: ${reason}\n`);
  process.exit(2);
}

try {
  // Loaded here and not at the top, so that a broken rules file is caught too.
  const { judge } = await import("./guard-rules.mjs");
  const reason = judge(JSON.parse(readFileSync(0, "utf8")));
  if (reason) block(reason);
} catch (error) {
  block(`the guard itself failed, so nothing goes through. ${error}`);
}
