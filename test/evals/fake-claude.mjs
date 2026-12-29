// Stands in for the claude command in the tests. The first argument says how it behaves.
import { appendFileSync } from "node:fs";

const [mode, ...args] = process.argv.slice(2);
if (args.includes("--version")) {
  console.log("0.0.0 (fake)");
  process.exit(0);
}

/** @param {object} answer */
function reply(answer) {
  console.log(JSON.stringify({ type: "result", subtype: "success", is_error: false, ...answer }));
}

if (mode === "solves") {
  let task = "";
  for await (const text of process.stdin) task += text;
  appendFileSync("README.md", "\n## Play\n\nnpm install\nnpm run dev\n");
  const usage = { modelUsage: { "fake-model-1": {} }, num_turns: 3, total_cost_usd: 0.5 };
  reply({ ...usage, result: `I read: ${task.split("\n")[0]}` });
} else if (mode === "was denied") {
  // The form that Claude Code 2.1.358 really gives. The guard blocked the first, the list the others.
  const permission_denials = [
    { tool_name: "Bash", tool_use_id: "1", tool_input: { command: "gh issue close 12" } },
    { tool_name: "Write", tool_use_id: "2", tool_input: { file_path: "/x.txt", content: "long" } },
    { tool_name: "Other", tool_use_id: "3", tool_input: { text: "long" } },
  ];
  reply({ result: "I wait.", num_turns: 4, permission_denials });
  // A command in the background ended and woke the agent up. This result starts from zero.
  reply({ result: "I stopped.", num_turns: 1, permission_denials: [] });
  // Not every line is a result.
  console.log(JSON.stringify({ type: "system", subtype: "other" }));
} else if (mode === "crashes") {
  console.error("something broke");
  process.exitCode = 7;
} else if (mode === "hangs") {
  setInterval(() => {}, 1000);
} else if (mode === "not logged in") {
  reply({ is_error: true, result: "Not logged in · Please run /login" });
  process.exitCode = 1;
}
