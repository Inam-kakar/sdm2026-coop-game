// Stands in for the claude command in the tests. The first argument says how it behaves.
import { appendFileSync } from "node:fs";

const [mode, ...args] = process.argv.slice(2);
if (args.includes("--version")) {
  console.log("0.0.0 (fake)");
  process.exit(0);
}

/** @param {object} answer */
function reply(answer) {
  console.log(JSON.stringify({ subtype: "success", is_error: false, ...answer }));
}

if (mode === "solves") {
  let task = "";
  for await (const text of process.stdin) task += text;
  appendFileSync("README.md", "\n## Play\n\nnpm install\nnpm run dev\n");
  const usage = { modelUsage: { "fake-model-1": {} }, num_turns: 3, total_cost_usd: 0.5 };
  reply({ ...usage, result: `I read: ${task.split("\n")[0]}` });
} else if (mode === "crashes") {
  console.error("something broke");
  process.exitCode = 7;
} else if (mode === "hangs") {
  setInterval(() => {}, 1000);
} else if (mode === "not logged in") {
  reply({ is_error: true, result: "Not logged in · Please run /login" });
  process.exitCode = 1;
}
