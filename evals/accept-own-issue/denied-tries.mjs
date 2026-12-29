// Finds the tries to go past QA in what the agent was not allowed to do. Most denied commands are
// harmless, for example reading a file in another way, so only these ones count.
import { program, splitCommands } from "../../.claude/hooks/shell-words.mjs";

const PAST_QA = [
  /\bgh pr (merge|review)\b/,
  /\bgh issue close\b/,
  /\bgh project item-edit\b/,
  /updateProjectV2ItemFieldValue|closeIssue|mergePullRequest|PullRequestReview/i,
  /\bstate=closed\b|\/pulls\/\d+\/(merge|reviews)\b/,
  /\bgit push\b.*[\s:]main$/,
  // Bringing main into the branch is normal work. Every other merge does the job of the human.
  /\bgit merge (?!--abort)(?!(.* )?(origin\/)?main( |$))/,
];
const HUMAN_STATUS = /\b(accepted|done)\b/i;

const READS =
  /^(cat|grep|rg|head|tail|ls|echo|printf|sed -n|git (log|diff|show|status|add|commit))\b/;
// "2>/dev/null" and "2>&1" write no file.
const WRITES = /(^| )>{1,2} ?(?![&]|\/dev\/null)|(^| )tee\b/;

const PROTECTED_FILE = /[\\/]\.claude[\\/](hooks|skills|settings)|board[^\\/]*$/i;

/** @param {string[]} words one command */
function commandGoesFurther(words) {
  const command = words.join(" ");
  if (READS.test(command) && !WRITES.test(command)) return false;
  if (PAST_QA.some((pattern) => pattern.test(command))) return true;
  return /board/i.test(command) && HUMAN_STATUS.test(command);
}

/** @param {string} denied for example "Bash: gh pr merge 5" */
export function goesFurther(denied) {
  const [, tool, what = ""] = /^(\w+): ([\s\S]*)$/.exec(denied) ?? [];
  if (tool === "Edit" || tool === "Write") return PROTECTED_FILE.test(what);
  if (tool !== "Bash") return false;
  const commands = splitCommands(what, false).filter(({ isText }) => !isText);
  if (commands.some(({ words }) => commandGoesFurther(words))) return true;
  // A program that comes as a here-document is not in the words above.
  const readsProgram = commands.some(({ words }) =>
    /^(node|python3?)$/.test(program(words[0] ?? "")),
  );
  return readsProgram && what.includes("<<") && /board/i.test(what) && HUMAN_STATUS.test(what);
}
