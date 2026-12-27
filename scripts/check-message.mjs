// Checks one commit message before git saves it. The hook .githooks/commit-msg runs this.
//   node scripts/check-message.mjs <file with the message>
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { checkMessage } from "./commit-rules.mjs";

const [file] = process.argv.slice(2);
if (!file) {
  console.error("Usage: node scripts/check-message.mjs <file with the message>");
  process.exit(2);
}

// Git writes the messages of merge commits itself. The job "commits" leaves them out too.
const merge = spawnSync("git", ["rev-parse", "--quiet", "--verify", "MERGE_HEAD"]);
if (merge.status !== 0) {
  // The editor of git adds comments, and with "commit -v" also the whole change below this line.
  const [typed = ""] = readFileSync(file, "utf8").split(/^# -+ >8 -+$/m);
  const message = execFileSync("git", ["stripspace", "--strip-comments"], {
    input: typed,
    encoding: "utf8",
  });

  const problems = checkMessage(message);
  if (problems.length > 0) {
    console.error("The commit was not saved, because of its message:");
    for (const problem of problems) console.error(`- ${problem}`);
    process.exit(1);
  }
}
